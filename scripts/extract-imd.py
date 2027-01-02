"""Extract Chennai-area IMD daily grids. Supply imdYYYY.nc from IMD Pune in dist/."""
from datetime import date, timedelta
from pathlib import Path
import json
from scipy.io import netcdf_file

# IMD 0.25 degree daily rainfall, Pai et al. (2014)
# https://imdpune.gov.in/cmpg/Griddata/Rainfall_25_NetCDF.html
out = {}
for day in "2015-12-01 2021-05-01 2021-11-11 2023-12-04 2024-10-15 2024-11-30".split():
    start = date.fromisoformat(day)
    with netcdf_file(f"dist/imd{start.year}.nc", "r", mmap=False) as f:
        v = f.variables
        assert v["TIME"].units.startswith(b"days since 1900-12-31")
        for delta in range(-2, 2):
            end = start + timedelta(days=delta)
            i = end.timetuple().tm_yday - 1
            assert v["TIME"][i] == (end - date(1900, 12, 31)).days
            cells = []
            for y, lat in enumerate(v["LATITUDE"][:]):
                if not 12.5 <= lat <= 13.5:
                    continue
                for x, lon in enumerate(v["LONGITUDE"][:]):
                    if 79.75 <= lon <= 80.5:
                        mm = float(v["RAINFALL"][i, y, x])
                        if mm >= 0:
                            cells.append([float(lat), float(lon), round(mm, 2)])
            assert cells
            out[end.isoformat()] = cells
Path("engine/src/data/imd-days.json").write_text(json.dumps(out, separators=(",", ":")).replace(']],"', ']],\n"') + "\n")
