# Rail & Air | Washington State

Interactive companion to Layout 05. This static site uses ArcGIS Maps SDK for JavaScript 5.2 from Esri. A canvas overlay draws the basemap tiles, simplified government geometries and precomputed block records. Built-in map controls take over if the SDK cannot load.

Run a local HTTP server in this directory, for example `python -m http.server 8000`, then open http://localhost:8000/. GitHub Pages serves the root of main. No API key or build step is needed.

## Views

- **Priority score**: distance weight x average of the PM2.5 and respiratory ranks. This is the main result.
- **PM2.5 screen**: grid concentrations and respiratory rank within 500 m of rail.
- **Stress tests**: the main result recalculated with one choice changed, plus the Layout 04 formula.

The place list can show residents or the share of residents within 500 m of rail. Optional layers show possible coal routes, schools and hospitals.

## Search and tools

- Search by city, five-digit ZIP code or street address. ZIP codes use 2020 Census ZIP areas. Addresses are sent to the U.S. Census geocoder and are never written to the shared link.
- City and ZIP profiles, a two-place comparison, CSV downloads, links to a view (for example `#zip=98404` or `#city=Yakima&lang=es`), English and Spanish, and a color-blind friendly palette.
- Basemaps are Esri raster tiles. Keep the on-map credits.

## Data files

- `blocks.json`: longitude, latitude, Census place, county, estimated 2026 residents, distance to rail in metres, distance weight, DOH PM rank, respiratory rank, score, annual PM, 24-hour PM, grid validity, block ID, test bit mask, PM2.5 decile, coal route bit mask, Census ZIP area.
- `tests.json`: test names, rules and totals. The position of each test is its bit in the test mask.
- `routes.json`: three BNSF routes described in a 2012 rail study, traced on WSDOT lines. Bits 1, 2 and 4 in the route mask are Gorge and I-5, Stampede Pass, and Stevens Pass.
- `zips.json`: simplified 2020 Census ZIP areas for Washington.
- `sites.json`: schools (0) and hospitals (1) within 2 km of active rail.
- `rail.json`, `state.json`, `500.json`, `1000.json`, `2000.json`: simplified display geometry.

No view predicts coal dust exposure or illness. See the in-app methods and guide.pdf for assumptions, sources and limitations.