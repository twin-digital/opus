extends RefCounted
## The Godot views of a folder, and the props that a view gets. Static functions with no state.
##
## A view is a file `<name>.gd` with `create() -> Node` and `update(node, props, viewport)`.
## Its sidecar `<name>.view.json` is `{ "kind": "godot", "componentType": "<ID>", "props": { "<name>": "<field ID>" } }`.

const KIND := "godot"
const SIDECAR_SUFFIX := ".view.json"

static var _name_pattern := RegEx.create_from_string("^[A-Za-z][A-Za-z0-9]*\\z")


## One prop for each name of the map whose field is in the definition and holds a value in the component.
static func props(map: Dictionary, definition: Dictionary, component: Dictionary) -> Dictionary:
	var ids := _field_ids(definition)
	var result := {}
	for name: String in map:
		var id: String = map[name]
		if ids.has(id) and component.has(id):
			result[name] = component[id]
	return result


## One `{ "kind": "field-not-defined", "name", "field" }` for each name of the map whose field is not in the definition.
static func map_problems(map: Dictionary, definition: Dictionary) -> Array:
	var ids := _field_ids(definition)
	var problems: Array = []
	for name: String in map:
		if not ids.has(map[name]):
			problems.append({"kind": "field-not-defined", "name": name, "field": map[name]})
	return problems


static func _field_ids(definition: Dictionary) -> Dictionary:
	var ids := {}
	for field: Dictionary in definition.get("fields", []):
		ids[field["id"]] = true
	return ids


static func _is_prop_map(value: Variant) -> bool:
	if typeof(value) != TYPE_DICTIONARY:
		return false
	for name: Variant in value:
		if typeof(name) != TYPE_STRING or _name_pattern.search(name) == null or typeof(value[name]) != TYPE_STRING:
			return false
	return true


## Gives `{ "views": { <ID>: { "sidecar": String, "view": RefCounted, "props": Dictionary } }, "errors": [String] }`.
static func collect_views(folder: String) -> Dictionary:
	if not DirAccess.dir_exists_absolute(folder):
		return {"views": {}, "errors": ["wishem: the folder %s does not exist." % folder]}
	var names: Array = []
	for file in DirAccess.get_files_at(folder):
		if file.ends_with(SIDECAR_SUFFIX):
			names.append(file)
	return collect_from(folder, names)


## Like `collect_views`, for the sidecar files in `names`. The order of `names` does not change the result.
static func collect_from(folder: String, names: Array) -> Dictionary:
	var sorted := names.duplicate()
	sorted.sort()
	var views := {}
	var errors: Array[String] = []
	var rejected := {}
	for sidecar_file: String in sorted:
		var entry := _load(folder, sidecar_file, errors)
		if entry.is_empty():
			continue
		var type: String = entry["componentType"]
		if rejected.has(type):
			errors.append("wishem: the sidecar %s names the component type %s of an earlier duplicate. No view is drawn." % [sidecar_file, type])
		elif views.has(type):
			errors.append("wishem: the sidecars %s and %s name the same component type %s. No view is drawn." % [views[type]["sidecar"], sidecar_file, type])
			views.erase(type)
			rejected[type] = true
		else:
			views[type] = {"sidecar": sidecar_file, "view": entry["view"], "props": entry["props"]}
	return {"views": views, "errors": errors}


## Gives `{ "componentType", "view", "props" }`, or an empty dictionary for an ignored or a wrong sidecar.
static func _load(folder: String, sidecar_file: String, errors: Array[String]) -> Dictionary:
	var json := JSON.new()
	var text := FileAccess.get_file_as_string(folder.path_join(sidecar_file))
	var sidecar: Variant = json.data if json.parse(text) == OK else null
	if typeof(sidecar) != TYPE_DICTIONARY or typeof(sidecar.get("kind")) != TYPE_STRING or typeof(sidecar.get("componentType")) != TYPE_STRING:
		errors.append("wishem: the sidecar %s is not a JSON object with a \"kind\" and a \"componentType\" that are text. No view is drawn." % sidecar_file)
		return {}
	if sidecar["kind"] != KIND:
		return {}
	if not sidecar.has("props"):
		errors.append("wishem: the sidecar %s has no prop map. Run the generator to write it. No view is drawn." % sidecar_file)
		return {}
	if not _is_prop_map(sidecar["props"]):
		errors.append("wishem: the sidecar %s has an entry \"props\" that is not a map from names to field IDs. No view is drawn." % sidecar_file)
		return {}
	var view_file := sidecar_file.trim_suffix(SIDECAR_SUFFIX) + ".gd"
	var path := folder.path_join(view_file)
	if not ResourceLoader.exists(path):
		errors.append("wishem: the sidecar %s has no view file %s. No view is drawn." % [sidecar_file, view_file])
		return {}
	var script: Variant = load(path)
	if not script is GDScript or not (script as GDScript).can_instantiate():
		errors.append("wishem: the view file %s of the sidecar %s does not load. No view is drawn." % [view_file, sidecar_file])
		return {}
	var view: Object = (script as GDScript).new()
	if not view.has_method("create") or not view.has_method("update"):
		errors.append("wishem: the view file %s of the sidecar %s has no create and update functions. No view is drawn." % [view_file, sidecar_file])
		return {}
	return {"componentType": sidecar["componentType"], "view": view, "props": sidecar["props"]}
