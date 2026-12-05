# Gridiron

Football companion to Diamond (NFL), served at `bjeisenberg11.github.io/diamond/gridiron/`.

- `index.html` is the built app (one self-contained page). Edit `src/`, then run `npm install` and `npm run build` here.
- `data/` is built from nflverse open data by `tools/build_data.py` (Python 3, pandas, scikit-learn). The GitHub Action `.github/workflows/gridiron-data.yml` reruns it every Tuesday and Friday and commits changes; it can also be run by hand from the Actions tab.
- `tools/hofmodel.py` is the Hall of Fame model: logistic regression on drafted players since 1980
  (All-Pro, Pro Bowls, weighted AV, MVP/OPOY/DPOY, Super Bowl titles, position). It refits on every data build.
- The version shows in the Status tab, which also has Check for update.
