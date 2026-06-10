"""
app.py — Servidor Flask — Ordenação Interativos
Execute: python app.py
Acesse:  http://localhost:5000
"""

import sys, os, traceback
sys.path.insert(0, os.path.dirname(__file__))

from flask import Flask, jsonify, request, send_from_directory
from features.algorithms import ALGORITHMS, run_algorithm_sync
from features.api        import get_data, list_fields
from features.search     import (SEARCH_ALGORITHMS, linear_search,
                                  binary_search, substring_search,
                                  compare_search_performance)

BASE_DIR     = os.path.dirname(__file__)
TEMPLATE_DIR = os.path.join(BASE_DIR, "structure")
STATIC_DIR   = os.path.join(BASE_DIR, "static")

app = Flask(__name__, static_folder=STATIC_DIR, template_folder=TEMPLATE_DIR)


# ── Estáticos ─────────────────────────────────────────────────────────────────

@app.route("/")
def index():
    return send_from_directory(TEMPLATE_DIR, "index.html")

@app.route("/styles/<path:filename>")
def serve_styles(filename):
    return send_from_directory(os.path.join(BASE_DIR, "styles"), filename)

@app.route("/features/<path:filename>")
def serve_features(filename):
    return send_from_directory(os.path.join(BASE_DIR, "features"), filename)


# ── API — dados ───────────────────────────────────────────────────────────────

@app.route("/api/fields")
def api_fields():
    return jsonify(list_fields())

@app.route("/api/data")
def api_data():
    field = request.args.get("field", "gdp")
    size  = max(5, min(int(request.args.get("sample_size", 16)), 100))
    try:
        return jsonify({"ok": True, "data": get_data(field, size)})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


# ── API — ordenação ───────────────────────────────────────────────────────────

@app.route("/api/algorithms")
def api_algorithms():
    return jsonify({k: {"name":a["name"],"ds":a["ds"],"description":a["description"],
                        "pseudo":a["pseudo"],"complexity":a["complexity"]}
                    for k, a in ALGORITHMS.items()})

@app.route("/api/steps")
def api_steps():
    algo_key = request.args.get("algorithm", "selection")
    field    = request.args.get("field", "gdp")
    size     = int(request.args.get("sample_size", 16))
    if algo_key not in ALGORITHMS:
        return jsonify({"ok": False, "error": "Algoritmo desconhecido"}), 400
    try:
        data  = get_data(field, size)
        algo  = ALGORITHMS[algo_key]
        steps = list(algo["fn"]([x.copy() for x in data]))
        compact = []
        for s in steps:
            step = {k: v for k, v in s.items() if k != "arr"}
            if s["type"] in ("swap","set","done","sorted") and "arr" in s:
                step["arr"] = s["arr"]
            compact.append(step)
        return jsonify({"ok":True,"algorithm":algo["name"],"data":data,
                        "steps":compact,"total":len(compact)})
    except Exception as e:
        traceback.print_exc()
        return jsonify({"ok": False, "error": str(e)}), 500

@app.route("/api/compare")
def api_compare():
    field = request.args.get("field", "gdp")
    size  = int(request.args.get("sample_size", 16))
    try:
        data    = get_data(field, size)
        results = [{"key": k, **run_algorithm_sync(k, data)} for k in ALGORITHMS]
        return jsonify({"ok": True, "results": results, "count": len(data)})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


# ── API — busca ───────────────────────────────────────────────────────────────

@app.route("/api/search/meta")
def api_search_meta():
    return jsonify({k: {"name":a["name"],"ds":a["ds"],"description":a["description"],
                        "pseudo":a["pseudo"],"complexity":a["complexity"]}
                    for k, a in SEARCH_ALGORITHMS.items()})

@app.route("/api/search/steps")
def api_search_steps():
    algo_key   = request.args.get("algorithm", "linear")
    field      = request.args.get("field", "gdp")
    size       = int(request.args.get("size", 16))
    target_str = request.args.get("target", "")
    substr     = request.args.get("substring", "")
    sorted_asc = request.args.get("sorted_asc", "false") == "true"
    try:
        data = get_data(field, size)
        if sorted_asc:
            data = sorted(data, key=lambda x: x["val"])
        if substr:
            gen = substring_search(data, substr)
        elif algo_key == "binary":
            target = float(target_str) if target_str else data[len(data)//2]["val"]
            gen = binary_search(data, target)
        else:
            target = float(target_str) if target_str else data[len(data)//2]["val"]
            gen = linear_search(data, target)
        steps = list(gen)
        compact = []
        for s in steps:
            step = {k: v for k, v in s.items() if k != "arr"}
            if s.get("type") in ("found","done","not_found","init") and "arr" in s:
                step["arr"] = s["arr"]
            compact.append(step)
        name = SEARCH_ALGORITHMS.get(algo_key, {}).get("name", algo_key)
        return jsonify({"ok":True,"algorithm":name,"data":data,
                        "steps":compact,"total":len(compact)})
    except Exception as e:
        traceback.print_exc()
        return jsonify({"ok": False, "error": str(e)}), 500

@app.route("/api/search/compare")
def api_search_compare():
    field     = request.args.get("field", "gdp")
    sizes_str = request.args.get("sizes", "10,50,100,500")
    sizes     = [int(x) for x in sizes_str.split(",") if x.strip().isdigit()]
    sizes     = [s for s in sizes if 5 <= s <= 1000]
    try:
        base = get_data(field, max(sizes))
        return jsonify({"ok": True, "results": compare_search_performance(base, sizes)})
    except Exception as e:
        return jsonify({"ok": False, "error": str(e)}), 500


# ── Start ─────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    print("=" * 50)
    print("  🔢  Ordenação Interativos — The Sort Engine")
    print("  🌍  Dados: Banco Mundial (ONU)")
    print("=" * 50)
    print("  Acesse: http://localhost:5000")
    print("  Parar:  Ctrl + C")
    print("=" * 50)
    app.run(debug=True, port=5000)
