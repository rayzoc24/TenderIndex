# TenderIndex

A traceable, project-level **Indian Infrastructure Cost Benchmarking Database** built for EPC tendering, preliminary estimation, and bid/no-bid analysis across Metro Rail, Tunnelling, Hydropower, Pumped Storage, Water/Pumping Stations, and Bridges.

### Key Capabilities
- **Scope-Normalized Records:** Separates Civil, E&M, Trackwork, Land Acquisition, Utility Shifting, and IDC to prevent apples-to-oranges comparisons.
- **Jan 2027 Price Normalization:** Converts historical project costs to a common January 2027 price level using WPI and CPWD Cost Indices.
- **Source Governance (Grades A–D):** Stores full source citations (DPRs, LoAs, MoHUA, CEA, CWC) and automatically excludes Grade D or unverified records from benchmark statistics.
- **Automated 13-Sheet Excel Engine:** Generates a formula-driven `.xlsx` workbook (`MINIFS`, `MEDIAN`, `PERCENTILE.INC`, `XLOOKUP`) directly from SQLite via `openpyxl`.
- **Interactive Web Dashboard:** Filterable Next.js + Tailwind interface with live escalation toggles, regional range plots, and slide-over project dossiers.
