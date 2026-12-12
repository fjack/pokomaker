#!/bin/bash
set -e
mkdir -p .cache
fetch() { if [ ! -s ".cache/$1" ]; then curl --retry 2 --max-time 24 -fLsS "$2" -o ".cache/$1" || echo "missing $1"; fi; }
export -f fetch
for id in 1201 2533 1214 1235 1229 2559 765 710 439 1221 1292 1280 1416 1339 1338 1483 1040 1001 1002 1003 1004 1005 1006 1007 1008 1009 1010 1407 1975 1969 695 1368 1061 1042 1046 1105 1076 696 1187 1100 1135 1104 1119 1152 1196 1044 1059 1121 502 1052 1055 1047 1148 1163 1115 1120 694 1154 452 451 2057 2058 2059 1544 1859 1405 1398 1476 1809 1409 1977 1981 454 564 453 562 679 1520 561 1414 1519 2046 2047 2048 2051 2050 2045 1326 1328 1324 1517 1340 465 466 464 1985 1833 2088 1351 3381 1521 449 1353 1330 1703 1622 2105 2101 1538 2663 2661 2660 2665 2664 2667 1181 1147 1171 530 1369; do
echo "$id.html https://pokopia.xzonn.top/i/$id"; done | xargs -P 4 -n 2 bash -c 'fetch "$1" "$2"; sleep 0.25' fetch &
fetch 934341b277a69415c02efa28b5d5fbdd.png 'https://img.gamewith.jp/img/934341b277a69415c02efa28b5d5fbdd.png' &
for m in witheredwastelands bleakbeach rockyridges sparklingskylands palettetown bubblybasin; do
for x in 0 1 2 3 4 5 6 7; do for y in 0 1 2 3 4 5 6 7; do echo "$m-$x-$y.png https://www.serebii.net/pokemonpokopia/locations/$m/tile_2-$x-$y.png"; done; done; done |xargs -P 5 -n 2 bash -c 'fetch "$1" "$2"' fetch
wait
