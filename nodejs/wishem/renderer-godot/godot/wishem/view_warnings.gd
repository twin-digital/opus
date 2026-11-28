extends RefCounted
## The warnings about the views and the definitions, as dictionaries and as lines. Static functions with no state.

const Views = preload("res://wishem/views.gd")


## One dictionary for each warning: `{ "kind", "sidecar", "componentType", "fields"?, "name"? }`.
## Sorted by sidecar, component type, name, kind, and then the position before the sort.
static func view_warnings(views: Dictionary, definitions: Array) -> Array:
	var by_id := {}
	for definition: Dictionary in definitions:
		by_id[definition["id"]] = definition
	var warnings: Array = []
	for type: String in views:
		var sidecar: String = views[type]["sidecar"]
		if not by_id.has(type):
			warnings.append({"kind": "component-type-not-defined", "sidecar": sidecar, "componentType": type})
			continue
		for problem: Dictionary in Views.map_problems(views[type]["props"], by_id[type]):
			warnings.append({"kind": "field-not-defined", "sidecar": sidecar, "componentType": type, "name": problem["name"], "fields": [problem["field"]]})
	var ranked: Array = []
	for index in warnings.size():
		ranked.append({"warning": warnings[index], "index": index})
	ranked.sort_custom(_before)
	return ranked.map(func(item: Dictionary) -> Dictionary: return item["warning"])


## One line, with the text of `describeWarning` of renderer-react.
static func describe_warning(warning: Dictionary) -> String:
	var fields: Array = warning.get("fields", [])
	match warning["kind"]:
		"component-type-not-defined":
			return "wishem: the sidecar %s names the component type %s, which no definition has. No view is drawn for it." % [warning["sidecar"], warning["componentType"]]
		"field-not-defined":
			return "wishem: the sidecar %s: the prop \"%s\" names the field %s, which the component type %s does not have. The prop has no value." % [warning["sidecar"], warning["name"], fields[0], warning["componentType"]]
	return ""


static func _before(a: Dictionary, b: Dictionary) -> bool:
	var x: Dictionary = a["warning"]
	var y: Dictionary = b["warning"]
	for key in ["sidecar", "componentType"]:
		if x[key] != y[key]:
			return x[key] < y[key]
	var x_name: String = x.get("name", "")
	var y_name: String = y.get("name", "")
	if x_name != y_name:
		return x_name < y_name
	if x["kind"] != y["kind"]:
		return x["kind"] < y["kind"]
	return a["index"] < b["index"]
