"""
search.py — Busca Linear e Binária em Python (geradores yield)
"""

from typing import Generator, List, Dict, Any

Step = Dict[str, Any]


def linear_search(arr: List[Dict], target_val: float) -> Generator[Step, None, None]:
    n = len(arr)
    found = []
    for i, item in enumerate(arr):
        match = abs(item["val"] - target_val) < 1e-6
        yield {"type":"probe","i":i,"match":match,"arr":[x.copy() for x in arr],
               "msg":f"[{i}] {item['name']}: {item['label']}","line":3}
        if match:
            found.append(i)
            yield {"type":"found","i":i,"arr":[x.copy() for x in arr],
                   "msg":f"✓ Encontrado: {item['name']} = {item['label']}","line":4}
    msg = (f"Linear concluída — {len(found)} resultado(s) em {n} comparações."
           if found else f"Não encontrado após {n} comparações.")
    yield {"type":"done" if found else "not_found","indices":found,
           "arr":[x.copy() for x in arr],"msg":msg,"line":6}


def binary_search(arr: List[Dict], target_val: float) -> Generator[Step, None, None]:
    """Array deve estar ordenado de forma CRESCENTE."""
    n = len(arr)
    low, high = 0, n - 1
    found_idx = None
    comparisons = 0

    yield {"type":"init","low":low,"high":high,"mid":(low+high)//2,
           "arr":[x.copy() for x in arr],
           "msg":f"Intervalo inicial [{low}..{high}] — {n} elementos","line":2}

    while low <= high:
        mid = (low + high) // 2
        comparisons += 1
        item = arr[mid]
        yield {"type":"probe","low":low,"mid":mid,"high":high,"i":mid,
               "arr":[x.copy() for x in arr],
               "msg":f"Meio=[{mid}] {item['name']} ({item['label']}) | intervalo [{low}..{high}]","line":3}

        if abs(item["val"] - target_val) < 1e-6:
            found_idx = mid
            yield {"type":"found","low":low,"mid":mid,"high":high,"i":mid,
                   "arr":[x.copy() for x in arr],
                   "msg":f"✓ Encontrado em [{mid}]: {item['name']} = {item['label']}","line":4}
            break
        elif item["val"] < target_val:
            old = low; low = mid + 1
            yield {"type":"discard_left","low":low,"mid":mid,"high":high,"i":mid,
                   "arr":[x.copy() for x in arr],
                   "msg":f"{item['name']} < alvo → descartando [{old}..{mid}]","line":6}
        else:
            old = high; high = mid - 1
            yield {"type":"discard_right","low":low,"mid":mid,"high":high,"i":mid,
                   "arr":[x.copy() for x in arr],
                   "msg":f"{item['name']} > alvo → descartando [{mid}..{old}]","line":7}

    if found_idx is not None:
        yield {"type":"done","indices":[found_idx],"arr":[x.copy() for x in arr],
               "msg":f"Binária: encontrado em {comparisons} comparação(ões)! log₂{n}≈{n.bit_length()-1}","line":9}
    else:
        yield {"type":"not_found","indices":[],"arr":[x.copy() for x in arr],
               "msg":f"Binária: não encontrado após {comparisons} comparação(ões).","line":9}


def substring_search(arr: List[Dict], query: str) -> Generator[Step, None, None]:
    n = len(arr)
    q = query.lower().strip()
    found = []
    for i, item in enumerate(arr):
        match = q in item["name"].lower()
        yield {"type":"probe","i":i,"match":match,"arr":[x.copy() for x in arr],
               "msg":f"[{i}] {item['name']} — contém '{query}'? {'✓ Sim' if match else '✗ Não'}","line":3}
        if match:
            found.append(i)
            yield {"type":"found","i":i,"arr":[x.copy() for x in arr],
                   "msg":f"✓ Match: '{item['name']}' contém '{query}'","line":4}
    msg = (f"Substring '{query}': {len(found)} resultado(s) em {n} verificações."
           if found else f"Nenhum país contém '{query}' — {n} verificações.")
    yield {"type":"done" if found else "not_found","indices":found,
           "arr":[x.copy() for x in arr],"msg":msg,"line":6}


def compare_search_performance(arr: List[Dict], sizes: List[int]) -> List[Dict]:
    results = []
    for n in sizes:
        data = sorted(arr[:n] if len(arr) >= n else arr[:], key=lambda x: x["val"])
        if not data: continue
        target = data[len(data)//2]["val"]
        lin = sum(1 for s in linear_search(data, target) if s["type"] == "probe")
        bin_ = sum(1 for s in binary_search(data, target) if s["type"] == "probe")
        results.append({"n": n, "linear": lin, "binary": bin_})
    return results


SEARCH_ALGORITHMS = {
    "linear": {
        "name": "Busca Linear", "ds": "Array (qualquer ordem)",
        "description": "Percorre o array do início ao fim comparando cada elemento com o alvo. Funciona em qualquer array, ordenado ou não.\n\nNo pior caso verifica todos os n elementos. Ideal para arrays pequenos ou buscas únicas.\n\nÚnica opção para busca por substring (ex.: países que contém 'an').",
        "pseudo": ["procedure linearSearch(A, alvo):","  found = []","  for i = 0 to n-1:","    if A[i] == alvo: found.add(i)","    (ou: se substring em A[i].nome)","  return found"],
        "complexity": {"best":{"val":"O(1)","why":"Elemento na primeira posição"},"avg":{"val":"O(n)","why":"n/2 comparações em média"},"worst":{"val":"O(n)","why":"Elemento ausente ou no final"},"space":{"val":"O(1)","why":"Sem estrutura auxiliar"}},
    },
    "binary": {
        "name": "Busca Binária", "ds": "Array ordenado (obrigatório)",
        "description": "Exige array ordenado. Compara o alvo com o elemento do meio: se menor, descarta metade direita; se maior, descarta esquerda. O intervalo cai pela metade a cada passo.\n\nO(log n) comparações — para 1 milhão de elementos, basta ~20 comparações.\n\nA pré-condição de ordenação é fundamental: use os algoritmos de ordenação antes.",
        "pseudo": ["procedure binarySearch(A, alvo):  // A ordenado","  low=0; high=n-1","  while low <= high:","    mid = (low+high)/2","    if A[mid]==alvo: return mid","    elif A[mid]<alvo: low=mid+1","    else: high=mid-1","  return -1","  // O(log n) comparações"],
        "complexity": {"best":{"val":"O(1)","why":"Alvo está no meio"},"avg":{"val":"O(log n)","why":"Divide ao meio a cada passo"},"worst":{"val":"O(log n)","why":"log n divisões no máximo"},"space":{"val":"O(1)","why":"Iterativo, sem auxiliar"}},
    },
}
