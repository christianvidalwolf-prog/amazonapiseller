import sys, json, copy, re, time

# Configuración
S = sys.argv[1] if len(sys.argv) > 1 else '.'
sys.path.insert(0, S)

# Cargar dependencias
from build import *
from sp import *

# Cargar el pilot_spec
spec_file = sys.argv[2] if len(sys.argv) > 2 else f"{S}/pilot_spec_dci.json"
with open(spec_file, 'r') as f:
    spec = json.load(f)

# Cargar groups_final
with open(f"{S}/groups_final.json", 'r') as f:
    groups_final_list = json.load(f)

# Crear diccionario de grupos
G = {}
for group in groups_final_list:
    if 'key' in group:
        G[group['key']] = group

# Nombre de la familia
group_name = sys.argv[3] if len(sys.argv) > 3 else None

if not group_name:
    print("Uso: python3 run_group_dci.py <dir> <spec_file> <group_name> preview|submit")
    sys.exit(1)

# Cargar config de MP (Marketplace)
MP = "A1RKKUPIHCS9HS"  # Marketplace ID de España

# Obtener la especificación de la familia
if group_name not in spec:
    print(f"Error: Familia '{group_name}' no encontrada en spec")
    sys.exit(1)

g = spec[group_name]
mode = sys.argv[4] if len(sys.argv) > 4 else 'preview'

def log(o):
    open(f"{S}/write_log.jsonl", "a").write(json.dumps({"t": time.time(), **o}, ensure_ascii=False) + "\n")

# Build children mapping
if 'children' in g:
    children = {k: tuple(v) for k, v in g['children'].items()}
else:
    x = G[g['group']]
    children = {}
    for d in x['items']:
        if d['sku'] in g.get('excluded', {}):
            continue
        a = json.loads(json.dumps(d))
        size = re.sub(r'(\d)x', r'\1 x ', d['dim'] or d['size']).replace('cm', ' cm').replace('  ', ' ').strip()
        if d['pack'] > 1:
            size += f" (Pack x{d['pack']})"
        children[d['sku']] = (size, d['color'] or d['colort'].title())
    dup = [k for k, c in __import__('collections').Counter(children.values()).items() if c > 1]
    if dup:
        print('DUP combos', dup)
        sys.exit(1)

pt = g['productType_target']
theme = g['theme']
psku = g.get('parent_sku') or 'PARENT-' + group_name.upper()
title = g.get('title') or "ROCKING GIFTS " + group_name.replace('_', ' ').title()

# Obtener información completa de los hijos
# Necesitamos buscar en items.json
try:
    with open(f"{S}/items.json", 'r') as f:
        items = json.load(f)
    items_dict = {item['sku']: item for item in items}
except:
    items_dict = {}

full = {}
for s in children:
    if s in items_dict:
        full[s] = items_dict[s]
    else:
        # Crear estructura mínima
        full[s] = {'sku': s, 'attributes': {}}

def show(tag, st, r):
    global ok
    errs = [(i['code'], i['message'][:140], i.get('attributeNames')) for i in r.get('issues', []) if i['severity'] == 'ERROR']
    if st != 200 or r.get('status') not in ('VALID', 'ACCEPTED') or errs:
        ok = False
        print(' ✗', tag, st, r.get('status'), errs[:3])
    else:
        print(' ✓', tag, st, r.get('status'))
    return errs

# Crear payload del padre
rep = next(iter(children))
extras = {}

if pt == 'TEAPOT':
    extras = {'number_of_sets': v(1)}
elif pt == 'LAMP':
    extras = {
        'power_source_type': vl('Eléctrico con cable'),
        'is_fragile': v(True),
        'included_components': vl('Lámpara de mosaico con cable'),
        'power_plug_type': v('type_c_2pin_eu'),
        'accepted_voltage_frequency': v('220v_240v_50hz')
    }
elif pt == 'WIND_CHIME':
    extras = {'is_fragile': v(True)}
elif pt == 'STORAGE_RACK':
    extras = {
        'unit_count': [{"value": 1, "type": {"language_tag": "es_ES", "value": "unidad"}, "marketplace_id": MP}],
        'included_components': vl('Especiero de madera con cajones de cerámica')
    }

# Crear attributes para el padre
if full[rep] and 'attributes' in full[rep]:
    child_attrs = full[rep]['attributes']
else:
    child_attrs = {}

pbody = parent_payload(child_attrs, pt, title, theme, extra=copy.deepcopy(extras) or None)

# Mostrar información
print(f"\n{'='*80}")
print(f"📦 Familia: {group_name}")
print(f"{'='*80}")
print(f"  Parent SKU: {psku}")
print(f"  Product Type: {pt}")
print(f"  Theme: {theme}")
print(f"  Title: {title}")
print(f"  Children: {len(children)}")

ok = True

# Validar padre
st, r = call("PUT", psku, pbody, {"mode": "VALIDATION_PREVIEW"})
show('PARENT', st, r)

def send(s, preview):
    cur = full[s]['summaries'][0]['productType'] if full[s] and 'summaries' in full[s] else None
    q = {"mode": "VALIDATION_PREVIEW"} if preview else None
    if cur == pt:
        size, color = children[s]
        ex = {'power_plug_type': full[s]['attributes'].get('power_plug_type') or v('no_plug')} if pt == 'SCULPTURE' else {}
        return "PATCH", call("PATCH", s, {"productType": pt, "patches": child_patches(psku, theme, size=size, color=color, extra=ex)}, q)
    return "PUT", call("PUT", s, child_body(s, psku, pt, theme, children[s][0], children[s][1], full, MP), q)

# Validar hijos
for s in children:
    m, (st, r) = send(s, True)
    show(s, st, r)

print(f"\n{group_name} preview {'OK' if ok else 'FALLOS'} {len(children)} hijos {pt} {theme} | {title}")

if mode == 'submit' and ok:
    print(f"\n🚀 Enviando a Amazon...")
    st, r = call("PUT", psku, pbody)
    log({"op": "PUT parent", "sku": psku, "group": group_name, "status": st, "resp": r})
    print('parent', st, r.get('status'))
    time.sleep(3)
    for s in children:
        m, (st, r) = send(s, False)
        log({"op": m + " child", "sku": s, "group": group_name, "size_color": children[s], "status": st, "resp": r})
        if r.get('status') != 'ACCEPTED':
            print(' child', s, st, r.get('status'), r.get('issues'))
    print(f"{group_name} ENVIADO")

