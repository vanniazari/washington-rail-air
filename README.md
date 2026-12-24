# Rail & Air | Washington State

Interactive companion to Layout 03. This static site uses ArcGIS Maps SDK for JavaScript 5.2 from Esri. MapView controls navigation, extents, zoom and block inspection. A canvas overlay draws simplified government geometries and precomputed block records. A basic map is available if the SDK cannot load.

Run a local HTTP server in this directory, for example `python -m http.server 8000`, then open http://localhost:8000/. GitHub Pages serves the root of main. No API key or build step is needed.

## Data

Each blocks.json row contains longitude, latitude, Census place, county, estimated 2026 residents, distance to rail in metres, distance weight, DOH PM rank, respiratory rank, score, annual PM, 24-hour PM, grid validity and block ID. Point locations represent census blocks. Distances and weights come from the original projected analysis. Display buffers are simplified for the web.

The five score classes and the 500 m screen answer separate questions. Neither predicts coal dust exposure or illnesses. See the in-app methods and guide.pdf for assumptions, agency sources and limitations.
