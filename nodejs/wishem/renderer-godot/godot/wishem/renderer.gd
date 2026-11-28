extends RefCounted
## Draws the Godot views from the part `store` of a port. It reads and subscribes only. It never closes the port.
##
## It adds one `Control` to `root` and keeps one node in it for each drawn component.
## `views` is the table of `Views.collect_views`. `viewport_size` is a `Callable` that gives a `Vector2`.

const Views = preload("res://wishem/views.gd")
const ViewWarnings = preload("res://wishem/view_warnings.gd")

## The text of each error that the renderer wrote.
var errors: Array[String] = []

## The text of each warning that the renderer wrote.
var warnings: Array[String] = []

var _views: Dictionary
var _viewport_size: Callable
var _layer: Control
var _unsubscribe: Callable
var _store: Variant = null
var _warning_text := ""
var _entries := {}
var _failed := {}
var _stopped := false


func _init(port: Variant, views: Dictionary, root: Node, viewport_size: Callable) -> void:
	_views = views
	_viewport_size = viewport_size
	_layer = Control.new()
	root.add_child(_layer)
	_unsubscribe = port.subscribe(func(_event: Dictionary) -> void: _sync(port))
	_sync(port)


## Gives `{ "entity", "component", "componentType" }` of the top visible node that holds the point, or an empty dictionary.
func entity_at(point: Vector2) -> Dictionary:
	if _stopped:
		return {}
	for index in range(_layer.get_child_count() - 1, -1, -1):
		var node := _layer.get_child(index)
		if not node is Control or not (node as Control).visible:
			continue
		if (node as Control).get_global_rect().has_point(point):
			var entry: Dictionary = _entries[node.get_instance_id()]
			return {"entity": entry["entity"], "component": entry["component"], "componentType": entry["componentType"]}
	return {}


## Removes the listener and frees the nodes. A second call does nothing.
func stop() -> void:
	if _stopped:
		return
	_stopped = true
	_unsubscribe.call()
	_unsubscribe = Callable()
	_entries = {}
	_layer.free()


func _sync(port: Variant) -> void:
	if _stopped:
		return
	var store: Variant = (port.read() as Dictionary).get("store")
	if is_same(store, _store):
		return
	_store = store
	_warn(store)
	var wanted: Array = []
	if typeof(store) == TYPE_DICTIONARY:
		wanted = _wanted(store)
	var kept := {}
	for item: Dictionary in wanted:
		kept[item["key"]] = true
	_remove_others(kept)
	var viewport: Vector2 = _viewport_size.call()
	var position := 0
	for item: Dictionary in wanted:
		var node := _node_for(item)
		if node == null:
			continue
		item["view"].update(node, item["props"], viewport)
		_layer.move_child(node, position)
		position += 1


func _warn(store: Variant) -> void:
	var lines: Array[String] = []
	if typeof(store) == TYPE_DICTIONARY:
		for warning: Dictionary in ViewWarnings.view_warnings(_views, (store as Dictionary).get("definitions", [])):
			lines.append(ViewWarnings.describe_warning(warning))
	var text := "\n".join(lines)
	if text == _warning_text:
		return
	_warning_text = text
	for line in lines:
		push_warning(line)
		warnings.append(line)


## One item for each definition that has a view, with the first component of its type in each entity, in the order of the entities and then the definitions.
func _wanted(store: Dictionary) -> Array:
	var items: Array = []
	for entity: Dictionary in store.get("entities", []):
		for definition: Dictionary in store.get("definitions", []):
			var type: String = definition["id"]
			if not _views.has(type):
				continue
			var component := _first_component(entity, type)
			if component.is_empty():
				continue
			items.append({
				"key": "%s:%s" % [component["id"], type],
				"entity": entity["id"],
				"component": component["id"],
				"componentType": type,
				"view": _views[type]["view"],
				"props": Views.props(_views[type]["props"], definition, component.get("fields", {})),
			})
	return items


## The first component of the entity with the type, or an empty dictionary.
func _first_component(entity: Dictionary, type: String) -> Dictionary:
	for component: Dictionary in entity.get("components", []):
		if component.get("type") == type:
			return component
	return {}


func _remove_others(kept: Dictionary) -> void:
	for id: int in _entries.keys():
		var entry: Dictionary = _entries[id]
		if not kept.has(entry["key"]):
			_entries.erase(id)
			_layer.remove_child(entry["node"])
			(entry["node"] as Node).free()
	for key: String in _failed.keys():
		if not kept.has(key):
			_failed.erase(key)


func _node_for(item: Dictionary) -> Node:
	for entry: Dictionary in _entries.values():
		if entry["key"] == item["key"]:
			entry["entity"] = item["entity"]
			return entry["node"]
	if _failed.has(item["key"]):
		return null
	var node: Variant = item["view"].create()
	if not node is Node:
		_failed[item["key"]] = true
		var message := "wishem: the view of the component type %s gave no node for the entity %s." % [item["componentType"], item["entity"]]
		errors.append(message)
		push_error(message)
		return null
	_layer.add_child(node)
	_entries[(node as Node).get_instance_id()] = {
		"key": item["key"],
		"entity": item["entity"],
		"component": item["component"],
		"componentType": item["componentType"],
		"node": node,
	}
	return node
