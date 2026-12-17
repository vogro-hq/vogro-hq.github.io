"""Publish one checked-out research revision as independent static pages."""

import argparse
import csv
import io
import json
import posixpath
import re
import shutil
import subprocess
from statistics import median
from datetime import date
from pathlib import Path, PurePosixPath
from math import dist, isclose
from urllib.parse import quote, unquote, urlsplit

from bs4 import BeautifulSoup
from jinja2 import Environment, FileSystemLoader, StrictUndefined
from markdown_it import MarkdownIt
from markupsafe import Markup

from render.matches import summarize, write_data
from publishing.reopenings import publish_reopenings

ROOT = Path(__file__).resolve().parents[1]
REPO = "https://github.com/harshilshahxyz/kras-g12c-dynamics"
ENGINE = Environment(
    loader=FileSystemLoader(ROOT), autoescape=True, undefined=StrictUndefined
)
MD = MarkdownIt("commonmark", {"html": False}).enable(["table", "strikethrough"])
HOME_ASSETS = (
    "favicon.svg",
    "favicon.ico",
    "apple-touch-icon.png",
    "study.css",
    "study.js",
    "motion.js",
    "kras-switch.png",
    "kras-run-1.png",
    "kras-run-1.mp4",
    "binding-site.png",
    "kras-6oim.png",
    "CNAME",
    ".nojekyll",
)
IMAGES = {".png", ".webp", ".jpg", ".jpeg", ".gif"}
TITLES = {
    "replica-matches": "Frame-level matches",
    "replicas": "Run summaries",
    "source-sha256": "Input checksums",
    "manifest": "Simulation file inventory",
    "closest": "Closest matches for 12 structures",
    "sotorasib-rmsd": "Pairwise structural distances",
    "reported-onset": "Reported ages at first use",
    "us-2025": "U.S. estimates by age group",
    "frequency-2025": "Use frequency in 2025",
    "los-angeles-high-schools": "Los Angeles high schools",
    "bay-area-ecigarettes": "Bay Area follow-up",
    "scenarios": "Hypothetical use trajectories",
}
FEATURED = (
    "docs/replicas/README.md",
    "docs/analysis.md",
    "docs/adolescent-use/README.md",
)
PAGES = {"README.md": "/research/overview/", "data/README.md": "/research/data/"}
DOWNLOADS = {"LICENSE", "CITATION.cff", "data/manifest.csv"}


def slug(text):
    return re.sub(r"[^\w -]", "", text.lower().strip()).replace(" ", "-") or "section"


def route(key):
    if key in PAGES:
        return PAGES[key]
    p = PurePosixPath(key).relative_to("docs").with_suffix("")
    if p.name.lower() == "readme":
        p = p.parent
    return "/research/" + ("/".join(slug(s) for s in p.parts) or "guide") + "/"


def csv_title(key):
    stem = PurePosixPath(key).stem
    return TITLES.get(stem, stem.replace("-", " ").replace("_", " ").capitalize())


def git(path, *args):
    return subprocess.check_output(["git", "-C", str(path), *args], text=True).strip()


def read_source(source):
    sha = git(source, "rev-parse", "HEAD")
    day = git(source, "show", "-s", "--format=%cs", "HEAD")
    if git(source, "status", "--porcelain", "--untracked-files=no"):
        raise ValueError("Build from a clean research checkout")
    files = {}
    for name in git(source, "ls-files", "-z").split("\0"):
        if not name:
            continue
        p = PurePosixPath(name)
        if any(s.startswith(".") for s in p.parts):
            continue
        if (
            name in DOWNLOADS
            or name in PAGES
            or (
                p.parts[0] == "docs"
                and p.suffix.lower() in IMAGES | {".md", ".npz", ".csv", ".pdf"}
            )
        ):
            path = source / name
            if (
                path.is_symlink()
                or not path.resolve().is_relative_to(source)
                or not path.is_file()
            ):
                raise ValueError(f"Refusing non-regular research asset {name}")
            files[name] = path
    return sha, date.fromisoformat(day), files


def local_links(doc, key, routes, sha):
    for tag in doc.find_all(["a", "img"]):
        attr = "src" if tag.name == "img" else "href"
        href = tag.get(attr, "")
        parts = urlsplit(href)
        if parts.netloc or parts.scheme:
            if parts.scheme not in ("http", "https", "mailto"):
                raise ValueError(f"Unsupported link in {key}")
            # A textual citation keeps the original DOI link without a remote badge.
            if (
                tag.name == "img"
                and parts.netloc == "zenodo.org"
                and parts.path.startswith("/badge/")
            ):
                tag.replace_with(tag.get("alt", "Zenodo"))
            continue
        if not parts.path:
            continue
        dest = unquote(parts.path)
        if dest.startswith("/"):
            dest = dest.lstrip("/")
        else:
            dest = posixpath.join(posixpath.dirname(key), dest)
        dest = posixpath.normpath(dest)
        if dest.startswith("../") or dest == ".." or "\\" in dest:
            raise ValueError(f"Invalid relative link in {key}")
        if dest in routes:
            url = routes[dest]
        elif dest + "/README.md" in routes:
            url = routes[dest + "/README.md"]
        elif dest.endswith("/tables") or dest == "docs":
            url = "/research/tables/" if dest.endswith("/tables") else "/research/"
        elif tag.name == "img" or dest.endswith((".csv", ".md", ".npz")):
            raise ValueError(f"Missing publication target {dest} from {key}")
        else:
            url = f"{REPO}/blob/{sha}/" + quote(dest)
        tag[attr] = url + ("#" + parts.fragment if parts.fragment else "")
        if tag.name == "img":
            tag["loading"] = "lazy"
            tag["decoding"] = "async"
            if tag.parent.name != "a":
                tag.wrap(doc.new_tag("a", href=url))


def render_report(key, path, routes, sha):
    # Keep source HTML inert. Restore just the disclosure elements used by the studies.
    raw = path.read_text(encoding="utf-8-sig")
    raw = re.sub(
        r"(?m)^<details>\s*<summary>([^<>\n]*)</summary>\s*$",
        r"\nVOOPENDETAIL \1\n",
        raw,
    )
    raw = re.sub(r"(?m)^</details>\s*$", r"\nVOCLOSEDETAIL\n", raw)
    html = MD.render(raw)
    html = re.sub(
        r"<p>VOOPENDETAIL ([^\n]*)</p>", r"<details><summary>\1</summary>", html
    )
    doc = BeautifulSoup(
        html.replace("<p>VOCLOSEDETAIL</p>", "</details>"), "html.parser"
    )
    title = (
        doc.h1.get_text(" ", strip=True)
        if doc.h1
        else PurePosixPath(key).stem.replace("-", " ").capitalize()
    )
    if doc.h1:
        doc.h1.decompose()
    local_links(doc, key, routes, sha)
    toc = []
    ids = set()
    headings = doc.find_all(re.compile("^h[1-6]$"))
    offset = 2 - min((int(h.name[1]) for h in headings), default=2)
    for h in headings:
        text = h.get_text(" ", strip=True)
        target = slug(text)
        j = 0
        while target in ids:
            j += 1
            target = f"{slug(text)}-{j}"
        ids.add(target)
        h["id"] = target
        h.name = f"h{min(6, int(h.name[1]) + offset)}"
        if h.name == "h2":
            toc.append((target, text))
    for tb in doc.find_all("table"):
        tb.wrap(
            doc.new_tag(
                "div",
                attrs={
                    "class": "scroll",
                    "tabindex": "0",
                    "role": "region",
                    "aria-label": "Research table",
                },
            )
        )
    for p in doc.find_all("p"):
        if p.find("img") and not p.get_text(strip=True):
            p["class"] = "illustration"
        elif (
            len(p.find_all("a")) >= 2
            and "·" in p.get_text()
            and len(p.get_text()) < 160
        ):
            p["class"] = "references"
    return {
        "title": title,
        "toc": toc,
        "body": Markup(str(doc)),
        "url": routes[key],
        "source": f"{REPO}/blob/{sha}/{quote(key)}",
        "key": key,
    }


def validate(output, *, check_header=False):
    pages = {}
    links = []
    header = ENGINE.get_template("publishing/header.html").render() if check_header else None
    for file in output.rglob("*.html"):
        html = file.read_text()
        if header and (html.count(header) != 1 or 'href="/header.css"' not in html):
            raise ValueError(f"Missing or inconsistent site header in {file}")
        doc = BeautifulSoup(html, "html.parser")
        if not doc.h1 or not doc.title:
            raise ValueError(f"Missing title in {file}")
        pages[file] = {tag["id"] for tag in doc.select("[id]")}
        for el in doc.select("[href], [src], [poster]"):
            for attr in ("href", "src", "poster"):
                if not el.has_attr(attr):
                    continue
                u = urlsplit(el[attr])
                if u.netloc or u.scheme:
                    continue
                target = output / unquote(u.path).lstrip("/") if u.path else file
                if target.is_dir():
                    target = target / "index.html"
                links.append((file, target, unquote(u.fragment)))
    for file, target, fragment in links:
        if not target.is_file() or (
            fragment and target in pages and fragment not in pages[target]
        ):
            raise ValueError(f"Broken link from {file} to {target}#{fragment}")


def publish_comparison(output):
    """Publish the frozen, noncommercial SimpleFold2 benchmark separately from the MD archive."""
    source = ROOT / "simplefold2"
    dest = output / "simplefold2"
    dest.mkdir()
    files = ("diversity.csv", "summary.csv", "all_fit_summary.csv", "geometry.csv", "between_seeds.csv")
    for file in files:
        shutil.copyfile(source / file, dest / file)

    def read(name):
        return list(csv.DictReader((source / name).read_text().splitlines()))

    traces = json.loads((source / "traces.json").read_text())
    rows, secondary = read("summary.csv"), read("all_fit_summary.csv")
    labels = ["6OIM"] + [f"SF2 {i}" for i in range(42, 47)]
    if len(rows) != 66 or [r["query"] for r in rows[60:]] != labels:
        raise ValueError("Expected 60 MD frames, 6OIM and five prediction seeds")
    if [r["query"] for r in rows] != [r["query"] for r in secondary]:
        raise ValueError("Mismatched alignment results")
    if len(traces["overlays"]) != len(labels) or len(traces["residues"]) != 162:
        raise ValueError("Unexpected trace count or length")
    for row, entry in zip(rows[60:], traces["overlays"]):
        if (entry["query"], entry["match"]) != (row["query"], row["closest_joint"]):
            raise ValueError("Overlay and closest snapshot disagree")
        if any(len(entry[k]) != 162 for k in ("md", "model", "dist")):
            raise ValueError("Incomplete comparison")
        for a, b, distance in zip(entry["md"], entry["model"], entry["dist"]):
            if len(a) != 3 or len(b) != 3 or not isclose(dist(a,b), distance, abs_tol=0.00015):
                raise ValueError("Displayed coordinates disagree with the distance profile")
        for region, spans in (("I", [(25,40)]), ("II", [(58,72)]), ("joint", [(25,40),(58,72)])):
            squares = [v*v for n,v in zip(traces["residues"], entry["dist"])
                       if any(a <= n <= b for a,b in spans)]
            if abs((sum(squares)/len(squares))**0.5 - float(row[region+"_at_joint"])) > 0.0001:
                raise ValueError("Switch measurements disagree with trace")
    chart = [r for r in read("diversity.csv") if r["fit"] == "outside" and r["region"] != "common"]
    if [r["region"] for r in chart] != ["I", "II", "joint"] or any(int(r["md_panel_count"]) != 12**5 for r in chart):
        raise ValueError("Unexpected diversity panels")
    def nearest(group):
        return median(float(r["nearest_48"]) for r in group)
    (dest / "index.html").write_text(ENGINE.get_template("simplefold2/page.html").render(
        chart=chart, rows=rows[60:], traces=traces, nearest=nearest(rows[61:]),
        md_nearest=nearest(rows[:60]), alt_nearest=nearest(secondary[61:]),
        alt_md=nearest(secondary[:60])))
    shutil.copyfile(source / "view.js", dest / "view.js")
    return chart


def publish_explorer(output):
    """Give the web viewer site navigation without changing the standalone download."""
    viewer = (ROOT / "explore.html").read_text()
    before, marker, rest = viewer.partition("<main>\n<header>")
    _, end, after = rest.partition("</header>")
    if not marker or not end or "<footer><span>" not in after:
        raise ValueError("Explorer layout changed. Check the site header and local viewer links.")
    before = before.replace("</head>", '<link rel="stylesheet" href="/header.css">\n</head>')
    # The viewer opens its methods panel through the local #read link.
    after = after.replace(
        "<footer><span>",
        '<footer><span><a id="read" href="#methods">Viewer methods</a> · '
        '<a href="/research/replicas/">Study</a> · ',
        1,
    )
    header = ENGINE.get_template("publishing/header.html").render()
    (output / "explore.html").write_text(before + header + "\n<main>" + after)


def inhibitor_summary():
    """Use the same sampled distances as the three-drug viewer."""
    drugs = json.loads((ROOT / "render/explorer/comparison.json").read_text())["drugs"]
    rows = []
    for drug in drugs:
        samples = [sample for run in drug["runs"] for sample in run["samples"]]
        rows.append({
            "name": drug["name"],
            "runs": len(drug["runs"]),
            "snapshots": len(samples),
            "near": sum(sample["distance"] <= 4 for sample in samples),
        })
    return rows


def build(source, output):
    sha, day, files = read_source(source.resolve())
    if output.exists() and any(output.iterdir()):
        raise ValueError("Use an empty build directory")
    output.mkdir(parents=True, exist_ok=True)
    for file in HOME_ASSETS:
        shutil.copyfile(ROOT / file, output / file)
    publish_explorer(output)
    publish_reopenings(output, ENGINE)
    for asset in ("header.css", "library.css", "tables.js", "contribute.js", "terms.css", "terms.js"):
        shutil.copyfile(ROOT / "publishing" / asset, output / asset)
    routes = {}
    tables = []
    downloads = []
    for key, path in files.items():
        if path.suffix.lower() == ".md":
            routes[key] = route(key)
            continue
        url = "/research/files/" + key
        dest = output / url.lstrip("/")
        dest.parent.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(path, dest)
        routes[key] = quote(url)
        if path.suffix.lower() == ".csv":
            rows = list(csv.reader(io.StringIO(path.read_text(encoding="utf-8-sig"))))
            if not rows or any(len(row) != len(rows[0]) for row in rows):
                raise ValueError(f"Malformed CSV {key}")
            row_url = "/research/tables/" + slug(path.stem) + "/"
            if row_url in routes.values():
                row_url = "/research/tables/" + slug(key.replace("/", "-")[:-4]) + "/"
            tables.append(
                {
                    "title": csv_title(key),
                    "url": row_url,
                    "download": quote(url),
                    "key": key,
                    "columns": rows[0],
                    "rows": rows[1:],
                    "source": f"{REPO}/blob/{sha}/{quote(key)}",
                }
            )
            routes[key] = row_url
        elif path.suffix.lower() not in IMAGES:
            downloads.append((key, routes[key]))
    if len(set(routes.values())) != len(routes):
        raise ValueError("Two source files map to the same URL")
    pages = {
        k: render_report(k, files[k], routes, sha)
        for k in routes
        if k.lower().endswith(".md")
    }
    reports = [pages[key] for key in FEATURED if key in pages]
    reports.extend(pages[k] for k in pages if k not in PAGES and k not in FEATURED)
    reports.extend(pages[k] for k in PAGES if k in pages)
    summary = summarize(source)
    # Link to fixed 3D frames only while the live table matches the archived run order.
    archived = json.loads((ROOT / "render/explorer/data.json").read_text())["runs"]
    summary["frames_match"] = all(
        a["times"] == b["times"] and a["matches"] == b["matches"]
        for a, b in zip(archived, summary["runs"])
    ) and len(archived) == len(summary["runs"])
    write_data(summary, output / "matches.js")
    (output / "index.html").write_text(ENGINE.get_template("index.html").render())
    publish_comparison(output)
    inhibitors = inhibitor_summary()
    structures = output / "research/structures"
    structures.mkdir(parents=True, exist_ok=True)
    (structures / "index.html").write_text(
        ENGINE.get_template("publishing/structures.html").render(inhibitors=inhibitors, **summary)
    )
    overview = BeautifulSoup(str(pages["README.md"]["body"]), "html.parser")
    introduction = next(
        (
            p.get_text(" ", strip=True)
            for p in overview.find_all("p")
            if not p.get("class") and not p.img
        ),
        "Research from VoGro Labs.",
    )
    shared = {
        "introduction": introduction,
        "sha": sha,
        "day": day.strftime("%B %d, %Y").replace(" 0", " "),
        "repo": REPO,
        "reports": reports,
        "tables": tables,
        "downloads": downloads,
    }

    def page(kind, title, url, **context):
        dest = output / url.strip("/") / "index.html"
        if dest.exists():
            raise ValueError(f"Duplicate page {url}")
        dest.parent.mkdir(exist_ok=True, parents=True)
        dest.write_text(
            ENGINE.get_template("publishing/research.html").render(
                kind=kind, title=title, url=url, **shared, **context
            )
        )

    page("library", "Research", "/research/", inhibitors=inhibitors,
         changed=summary["changed"], total=summary["total"])
    page("tables", "Data tables", "/research/tables/")
    for report in reports:
        page("paper", report["title"], report["url"], paper=report)
    for table in tables:
        page("table", table["title"], table["url"], table=table)
    (output / "research/revision.txt").write_text(sha + "\n")
    validate(output, check_header=True)
    print(f"Checked {len(reports)} reports and {len(tables)} tables at {sha}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("--out", type=Path, default=ROOT / "_site")
    args = parser.parse_args()
    build(args.source, args.out)
