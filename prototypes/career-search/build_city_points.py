"""python3 build_city_points.py cities15000.zip (GeoNames dump, see data/CREDITS.txt)."""
import json
import sys
from pathlib import Path
from zipfile import ZipFile

data = Path(__file__).parent / "data"
places = {(city.casefold(), state) for _, city, state, *_ in json.loads((data / "zip.json").read_text())}
points = {}
with ZipFile(sys.argv[1]) as source, source.open("cities15000.txt") as rows:
    for raw in rows:
        row = raw.decode("utf8").split("\t")
        if row[8] != "US" or row[6] != "P" or row[7] in ("PPLX", "PPLH", "PPLQ"):
            continue
        key = (row[1].casefold(), row[10])
        if key not in places:
            continue
        # Keep the largest municipality if the name occurs twice in a state.
        pop = int(row[14] or 0)
        if key not in points or pop > points[key][0]:
            points[key] = (pop, [row[1], row[10], round(float(row[4]), 5), round(float(row[5]), 5)])
payload = ",\n".join(json.dumps(points[k][1], ensure_ascii=False, separators=(",", ":")) for k in sorted(points))
(data / "cities.json").write_text("[\n" + payload + "\n]\n")
