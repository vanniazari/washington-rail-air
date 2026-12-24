# Rail & Air | Washington State

Interactive companion to Layout 05. This static site uses ArcGIS Maps SDK for JavaScript 5.2 from Esri. A canvas overlay draws simplified government geometries and precomputed block records. A basic map is available if the SDK cannot load.

Run a local HTTP server in this directory, for example `python -m http.server 8000`, then open http://localhost:8000/. GitHub Pages serves the root of main. No API key or build step is needed.

## Views

- **Priority score**: distance weight x average of the PM2.5 and respiratory ranks. This is the main result.
- **PM2.5 screen**: grid concentrations and respiratory rank within 500 m of rail.
- **Stress tests**: the main result recalculated with one choice changed, plus the Layout 04 formula.

The place list can show residents or the share of residents within 500 m of rail. Optional layers show possible coal routes, schools and hospitals.

## Data files

- `blocks.json`: longitude, latitude, Census place, county, estimated 2026 residents, distance to rail in metres, distance weight, DOH PM rank, respiratory rank, score, annual PM, 24-hour PM, grid validity, block ID, test bit mask, PM2.5 decile, coal route bit mask.
- `tests.json`: test names, rules and totals. The position of each test is its bit in the test mask.
- `routes.json`: three BNSF routes described in a 2012 rail study, traced on WSDOT lines. Bits 1, 2 and 4 in the route mask are Gorge and I-5, Stampede Pass, and Stevens Pass.
- `sites.json`: schools (0) and hospitals (1) within 2 km of active rail.
- `rail.json`, `state.json`, `500.json`, `1000.json`, `2000.json`: simplified display geometry.

No view predicts coal dust exposure or illness. See the in-app methods and guide.pdf for assumptions, sources and limitations.