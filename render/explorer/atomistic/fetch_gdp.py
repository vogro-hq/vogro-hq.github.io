"""Retrieve the specific Meagher GDP inputs used by the pilot."""
import hashlib
from pathlib import Path
from urllib.request import urlopen
base = "https://raw.githubusercontent.com/Acellera/htmd/c5f7abf7e1d5dc72724b41fe33bed7a644a52e83/htmd/share/builder/amberfiles/cofactors/"
for name, expected in {
    "GDP.frcmod":"a28d54440566bf54aa4e52785078b9b87d8802aea8de24a4cddb6740a6287997",
    "GDP.prepi":"0c7d08eeedbb969e0d2ae6d9381ae297c11c7c73545b09851c1d68045c3595d3",
}.items():
    with urlopen(base+name, timeout=30) as r:
        data = r.read()
    if hashlib.sha256(data).hexdigest()!=expected:
        raise ValueError(name)
    Path(name).write_bytes(data)
