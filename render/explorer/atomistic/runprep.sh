set -eu
export AMBERHOME=$PWD/amber PATH=$PWD/amber/bin:$PATH OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1
antechamber -i cap.sdf -fi sdf -o cap.mol2 -fo mol2 -at gaff2 -c bcc -nc 0 -s 2 -rn ADX >ac.log 2>&1
parmchk2 -i cap.mol2 -f mol2 -s 2 -o cap.frcmod
cat > cap.in <<'EOF'
source leaprc.gaff2
loadamberparams cap.frcmod
cap = loadmol2 cap.mol2
check cap
saveamberparm cap cap.top cap.rst
quit
EOF
tleap -f cap.in > cap.log 2>&1
