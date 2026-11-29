extends "res://tests/check.gd"

const Renderer = preload("res://wishem/renderer.gd")
const FakePort = preload("res://tests/fake_port.gd")
const Views = preload("res://wishem/views.gd")
const CT := "ct_00000000-0000-4000-8000-000000000001"
const OTHER := "ct_00000000-0000-4000-8000-000000000002"
const COLOR := "fld_color"
const SIZE := Vector2(640, 360)


## A view that makes a `ColorRect` for each component and records its calls.
class RectView:
	extends RefCounted
	var creates := 0
	var updates: Array = []
	var gives_node := true
	var visible := true
	var rect_size := Vector2(100, 100)

	func create() -> Node:
		creates += 1
		return ColorRect.new() if gives_node else null

	func update(node: Node, props: Dictionary, viewport: Vector2) -> void:
		updates.append({"node": node, "props": props, "viewport": viewport})
		var rect: ColorRect = node
		rect.visible = visible
		rect.size = rect_size
		rect.position = Vector2.ZERO


func _definition(id: String = CT, label: String = "Thing") -> Dictionary:
	return {"id": id, "label": label, "fields": [{"id": COLOR, "label": "Color", "type": "string"}]}


## The ID of the component of one type of one entity.
func _cid(entity: String, type: String) -> String:
	return "c_%s_%s" % [entity, type]


## An entity with one component for each key of `components`, in the order of the keys.
func _entity(id: String, components: Dictionary) -> Dictionary:
	var list: Array = []
	for type: String in components:
		list.append({"id": _cid(id, type), "type": type, "enabled": true, "fields": components[type]})
	return {"id": id, "enabled": true, "components": list}


func _store(entities: Array, definitions: Array = [_definition()]) -> Dictionary:
	return {"definitions": definitions, "entities": entities}


func _table(view: Object, type: String = CT) -> Dictionary:
	return {type: {"sidecar": "X.view.json", "view": view, "props": {"color": COLOR}}}


func _host() -> Node:
	var node := Node.new()
	(Engine.get_main_loop() as SceneTree).root.add_child(node)
	return node


func _size() -> Vector2:
	return SIZE


func _children(host: Node) -> Array:
	return host.get_child(0).get_children()


func test_draws_at_once_from_the_state_of_the_port() -> void:
	var host := _host()
	var view := RectView.new()
	var port := FakePort.new({"store": _store([_entity("e1", {CT: {COLOR: "#112233"}})])})
	var renderer := Renderer.new(port, _table(view), host, _size)
	assert_equal(view.creates, 1)
	assert_equal(_children(host).size(), 1)
	assert_equal(view.updates[0]["props"], {"color": "#112233"})
	assert_equal(view.updates[0]["viewport"], SIZE)
	renderer.stop()
	host.free()


func test_a_reference_list_prop_is_the_array_of_ids_and_the_entities_draw_at_the_top_level() -> void:
	var host := _host()
	var view := RectView.new()
	var deck := {"id": "deck", "label": "Deck", "fields": [{"id": "fld_cards", "label": "Cards", "type": "reference-list"}]}
	var table := _table(view)
	var deck_view := RectView.new()
	table["ct_deck"] = {"sidecar": "Deck.view.json", "view": deck_view, "props": {"cards": "fld_cards"}}
	deck["id"] = "ct_deck"
	var entities := [
		_entity("goat", {CT: {COLOR: "#111111"}}),
		_entity("owl", {CT: {COLOR: "#222222"}}),
		_entity("deck", {"ct_deck": {"fld_cards": ["goat", "owl"]}}),
	]
	var port := FakePort.new({"store": _store(entities, [_definition(), deck])})
	var renderer := Renderer.new(port, table, host, _size)
	assert_equal(deck_view.updates[0]["props"], {"cards": ["goat", "owl"]})
	assert_equal(_children(host).size(), 3)
	assert_true(renderer != null, "the renderer exists")


func test_a_field_change_keeps_the_node_and_gives_the_new_value() -> void:
	var host := _host()
	var view := RectView.new()
	var port := FakePort.new({"store": _store([_entity("e1", {CT: {COLOR: "#111111"}})])})
	var renderer := Renderer.new(port, _table(view), host, _size)
	var before: Node = _children(host)[0]
	port.apply(_store([_entity("e1", {CT: {COLOR: "#222222"}})]))
	assert_equal(_children(host).size(), 1)
	assert_true(is_same(_children(host)[0], before), "the node is the same object")
	assert_equal(view.creates, 1)
	assert_equal(view.updates.size(), 2)
	assert_equal(view.updates[1]["props"], {"color": "#222222"})
	assert_true(is_same(view.updates[1]["node"], before), "update gets the same node")
	renderer.stop()
	host.free()


func test_an_event_with_the_same_store_calls_no_view() -> void:
	var host := _host()
	var view := RectView.new()
	var store := _store([_entity("e1", {CT: {COLOR: "#111111"}})])
	var port := FakePort.new({"store": store})
	var renderer := Renderer.new(port, _table(view), host, _size)
	port.emit({"type": "applied"})
	port.emit({"type": "started"})
	assert_equal(view.updates.size(), 1)
	assert_equal(view.creates, 1)
	renderer.stop()
	host.free()


func test_a_removed_entity_leaves_the_tree_and_is_freed() -> void:
	var host := _host()
	var view := RectView.new()
	var port := FakePort.new({"store": _store([_entity("e1", {CT: {}}), _entity("e2", {CT: {}})])})
	var renderer := Renderer.new(port, _table(view), host, _size)
	var gone: Node = _children(host)[0]
	var kept: Node = _children(host)[1]
	port.apply(_store([_entity("e2", {CT: {}})]))
	assert_true(not is_instance_valid(gone), "the node is freed")
	assert_equal(_children(host), [kept])
	renderer.stop()
	host.free()


func test_a_new_entity_gives_one_new_node_in_the_order_of_the_entities() -> void:
	var host := _host()
	var view := RectView.new()
	var port := FakePort.new({"store": _store([_entity("e1", {CT: {}}), _entity("e3", {CT: {}})])})
	var renderer := Renderer.new(port, _table(view), host, _size)
	var first: Node = _children(host)[0]
	var last: Node = _children(host)[1]
	port.apply(_store([_entity("e1", {CT: {}}), _entity("e2", {CT: {}}), _entity("e3", {CT: {}})]))
	var nodes := _children(host)
	assert_equal(nodes.size(), 3)
	assert_equal(view.creates, 3)
	assert_true(is_same(nodes[0], first) and is_same(nodes[2], last), "the old nodes keep their objects")
	assert_true(not is_same(nodes[1], first) and not is_same(nodes[1], last), "the new node is in the middle")
	renderer.stop()
	host.free()


func test_a_component_that_keeps_its_id_and_gets_a_new_type_gets_a_new_node() -> void:
	var host := _host()
	var view := RectView.new()
	var other := RectView.new()
	var table := _table(view)
	table.merge(_table(other, OTHER))
	var definitions := [_definition(), _definition(OTHER, "Other")]
	var shared := "c_shared"
	var first := {"id": "e1", "enabled": true, "components": [{"id": shared, "type": CT, "enabled": true, "fields": {}}]}
	var second := {"id": "e1", "enabled": true, "components": [{"id": shared, "type": OTHER, "enabled": true, "fields": {}}]}
	var port := FakePort.new({"store": _store([first], definitions)})
	var renderer := Renderer.new(port, table, host, _size)
	var old_node: Node = _children(host)[0]
	port.apply(_store([second], definitions))
	var nodes := _children(host)
	assert_equal(nodes.size(), 1)
	assert_true(not is_same(nodes[0], old_node), "the new type has a new node")
	assert_equal(other.creates, 1)
	assert_equal(renderer.entity_at(Vector2(10, 10)), {"entity": "e1", "component": shared, "componentType": OTHER})
	renderer.stop()
	host.free()


func test_a_component_that_moves_to_another_entity_reports_the_current_entity() -> void:
	var host := _host()
	var view := RectView.new()
	var shared := "c_shared"
	var holder := {"id": "e1", "enabled": true, "components": [{"id": shared, "type": CT, "enabled": true, "fields": {}}]}
	var empty := {"id": "e2", "enabled": true, "components": []}
	var moved := {"id": "e2", "enabled": true, "components": [{"id": shared, "type": CT, "enabled": true, "fields": {}}]}
	var port := FakePort.new({"store": _store([holder, empty])})
	var renderer := Renderer.new(port, _table(view), host, _size)
	port.apply(_store([{"id": "e1", "enabled": true, "components": []}, moved]))
	assert_equal(_children(host).size(), 1)
	assert_equal(renderer.entity_at(Vector2(10, 10)), {"entity": "e2", "component": shared, "componentType": CT})
	renderer.stop()
	host.free()


func test_the_nodes_follow_the_entities_and_then_the_components() -> void:
	var host := _host()
	var view := RectView.new()
	var other := RectView.new()
	var table := _table(view)
	table.merge(_table(other, OTHER))
	var store := _store(
		[_entity("e1", {CT: {}, OTHER: {}}), _entity("e2", {OTHER: {}, CT: {}})],
		[_definition(OTHER, "Other"), _definition(CT)],
	)
	var renderer := Renderer.new(FakePort.new({"store": store}), table, host, _size)
	var nodes := _children(host)
	assert_equal(nodes.size(), 4)
	assert_true(is_same(view.updates[0]["node"], nodes[0]), "e1, thing")
	assert_true(is_same(other.updates[0]["node"], nodes[1]), "e1, other")
	assert_true(is_same(other.updates[1]["node"], nodes[2]), "e2, other")
	assert_true(is_same(view.updates[1]["node"], nodes[3]), "e2, thing")
	renderer.stop()
	host.free()


## A component of the type CT with the color.
func _rect(id: String, color: String, enabled: bool = true) -> Dictionary:
	return {"id": id, "type": CT, "enabled": enabled, "fields": {COLOR: color}}


func _entity_of(id: String, components: Array, enabled: bool = true) -> Dictionary:
	return {"id": id, "enabled": enabled, "components": components}


func test_two_components_of_one_type_make_two_nodes_in_order_each_with_its_own_fields() -> void:
	var host := _host()
	var view := RectView.new()
	var store := _store([_entity_of("e1", [_rect("ca", "#1d4ed8"), _rect("cb", "#b91c1c")])])
	var renderer := Renderer.new(FakePort.new({"store": store}), _table(view), host, _size)
	var nodes := _children(host)
	assert_equal(nodes.size(), 2)
	assert_equal(view.creates, 2)
	assert_equal(view.updates[0]["props"], {"color": "#1d4ed8"})
	assert_equal(view.updates[1]["props"], {"color": "#b91c1c"})
	assert_true(is_same(view.updates[0]["node"], nodes[0]), "ca first")
	assert_true(is_same(view.updates[1]["node"], nodes[1]), "cb second")
	assert_equal(renderer.entity_at(Vector2(10, 10)), {"entity": "e1", "component": "cb", "componentType": CT})
	renderer.stop()
	host.free()


func test_a_reorder_of_two_components_moves_the_nodes_and_keeps_them() -> void:
	var host := _host()
	var view := RectView.new()
	var port := FakePort.new({"store": _store([_entity_of("e1", [_rect("ca", "#111111"), _rect("cb", "#222222")])])})
	var renderer := Renderer.new(port, _table(view), host, _size)
	var a: Node = _children(host)[0]
	var b: Node = _children(host)[1]
	port.apply(_store([_entity_of("e1", [_rect("cb", "#222222"), _rect("ca", "#111111")])]))
	assert_true(is_same(_children(host)[0], b) and is_same(_children(host)[1], a), "the nodes swap")
	assert_equal(view.creates, 2)
	renderer.stop()
	host.free()


func test_a_disabled_entity_makes_no_node_even_with_enabled_components() -> void:
	var host := _host()
	var view := RectView.new()
	var store := _store([_entity_of("e1", [_rect("ca", "#111111")], false)])
	var renderer := Renderer.new(FakePort.new({"store": store}), _table(view), host, _size)
	assert_equal(_children(host).size(), 0)
	assert_equal(view.creates, 0)
	renderer.stop()
	host.free()


func test_a_disabled_component_makes_no_node_and_the_others_keep_their_order() -> void:
	var host := _host()
	var view := RectView.new()
	var store := _store([_entity_of("e1", [_rect("ca", "#111111"), _rect("cb", "#222222", false), _rect("cc", "#333333")])])
	var renderer := Renderer.new(FakePort.new({"store": store}), _table(view), host, _size)
	assert_equal(_children(host).size(), 2)
	assert_equal(view.updates[0]["props"], {"color": "#111111"})
	assert_equal(view.updates[1]["props"], {"color": "#333333"})
	renderer.stop()
	host.free()


func test_an_entity_with_no_component_makes_no_node() -> void:
	var host := _host()
	var view := RectView.new()
	var renderer := Renderer.new(FakePort.new({"store": _store([_entity_of("e1", [])])}), _table(view), host, _size)
	assert_equal(_children(host).size(), 0)
	renderer.stop()
	host.free()


func test_a_component_that_is_disabled_leaves_the_tree_and_a_new_node_comes_when_it_is_enabled() -> void:
	var host := _host()
	var view := RectView.new()
	var port := FakePort.new({"store": _store([_entity_of("e1", [_rect("ca", "#111111"), _rect("cb", "#222222"), _rect("cc", "#333333")])])})
	var renderer := Renderer.new(port, _table(view), host, _size)
	var old_b: Node = _children(host)[1]
	var id := old_b.get_instance_id()
	port.apply(_store([_entity_of("e1", [_rect("ca", "#111111"), _rect("cb", "#222222", false), _rect("cc", "#333333")])]))
	assert_equal(_children(host).size(), 2)
	assert_true(not is_instance_id_valid(id), "the node is freed")
	port.apply(_store([_entity_of("e1", [_rect("ca", "#111111"), _rect("cb", "#222222"), _rect("cc", "#333333")])]))
	var nodes := _children(host)
	assert_equal(nodes.size(), 3)
	assert_equal(view.creates, 4)
	assert_true(is_same(view.updates[view.updates.size() - 2]["node"], nodes[1]), "the new node is in the middle")
	assert_equal(view.updates[view.updates.size() - 2]["props"], {"color": "#222222"})
	renderer.stop()
	host.free()


func test_a_disabled_entity_leaves_the_tree_and_is_freed() -> void:
	var host := _host()
	var view := RectView.new()
	var port := FakePort.new({"store": _store([_entity_of("e1", [_rect("ca", "#111111")])])})
	var renderer := Renderer.new(port, _table(view), host, _size)
	port.apply(_store([_entity_of("e1", [_rect("ca", "#111111")], false)]))
	assert_equal(_children(host).size(), 0)
	assert_equal(renderer.entity_at(Vector2(10, 10)), {})
	renderer.stop()
	host.free()


func test_draws_no_component_of_a_type_with_no_view() -> void:
	var host := _host()
	var view := RectView.new()
	var store := _store([_entity("e1", {CT: {}, OTHER: {}})], [_definition(), _definition(OTHER, "Other")])
	var renderer := Renderer.new(FakePort.new({"store": store}), _table(view), host, _size)
	assert_equal(_children(host).size(), 1)
	renderer.stop()
	host.free()


func test_a_create_with_no_node_gives_one_error_and_the_other_views_draw() -> void:
	var host := _host()
	var bad := RectView.new()
	bad.gives_node = false
	var good := RectView.new()
	var table := _table(bad)
	table.merge(_table(good, OTHER))
	var store := _store([_entity("e1", {CT: {}, OTHER: {}})], [_definition(), _definition(OTHER, "Other")])
	var port := FakePort.new({"store": store})
	var renderer := Renderer.new(port, table, host, _size)
	assert_equal(_children(host).size(), 1)
	assert_equal(renderer.errors.size(), 1)
	assert_equal(good.updates.size(), 1)
	assert_equal(bad.updates.size(), 0)
	port.apply(_store(store["entities"].duplicate(), store["definitions"]))
	assert_equal(renderer.errors.size(), 1)
	renderer.stop()
	host.free()


func test_a_state_with_no_store_gives_no_node_and_no_error() -> void:
	var host := _host()
	var view := RectView.new()
	var renderer := Renderer.new(FakePort.new({"other": {}}), _table(view), host, _size)
	assert_equal(_children(host).size(), 0)
	assert_equal(renderer.errors, [])
	assert_equal(renderer.warnings, [])
	assert_equal(view.creates, 0)
	renderer.stop()
	host.free()


func test_entity_at_gives_the_top_visible_node() -> void:
	var host := _host()
	var view := RectView.new()
	var store := _store([_entity("e1", {CT: {}}), _entity("e2", {CT: {}})])
	var renderer := Renderer.new(FakePort.new({"store": store}), _table(view), host, _size)
	assert_equal(renderer.entity_at(Vector2(10, 10)), {"entity": "e2", "component": _cid("e2", CT), "componentType": CT})
	renderer.stop()
	host.free()


func test_entity_at_skips_a_hidden_node() -> void:
	var host := _host()
	var view := RectView.new()
	var port := FakePort.new({"store": _store([_entity("e1", {CT: {}}), _entity("e2", {CT: {}})])})
	var renderer := Renderer.new(port, _table(view), host, _size)
	(view.updates[1]["node"] as CanvasItem).visible = false
	assert_equal(renderer.entity_at(Vector2(10, 10)), {"entity": "e1", "component": _cid("e1", CT), "componentType": CT})
	(view.updates[0]["node"] as CanvasItem).visible = false
	assert_equal(renderer.entity_at(Vector2(10, 10)), {})
	renderer.stop()
	host.free()


func test_entity_at_gives_no_value_for_a_point_outside() -> void:
	var host := _host()
	var view := RectView.new()
	var store := _store([_entity("e1", {CT: {}})])
	var renderer := Renderer.new(FakePort.new({"store": store}), _table(view), host, _size)
	assert_equal(renderer.entity_at(Vector2(100, 100)), {})
	assert_equal(renderer.entity_at(Vector2(99, 99)), {"entity": "e1", "component": _cid("e1", CT), "componentType": CT})
	assert_equal(renderer.entity_at(Vector2(-1, 5)), {})
	renderer.stop()
	host.free()


func test_after_stop_the_nodes_are_freed_and_entity_at_gives_no_value() -> void:
	var host := _host()
	var view := RectView.new()
	var renderer := Renderer.new(FakePort.new({"store": _store([_entity("e1", {CT: {}})])}), _table(view), host, _size)
	var node: Node = view.updates[0]["node"]
	renderer.stop()
	assert_true(not is_instance_valid(node), "the node is freed")
	assert_equal(host.get_child_count(), 0)
	assert_equal(renderer.entity_at(Vector2(10, 10)), {})
	host.free()


func test_stop_two_times_does_nothing() -> void:
	var host := _host()
	var view := RectView.new()
	var port := FakePort.new({"store": _store([])})
	var renderer := Renderer.new(port, _table(view), host, _size)
	renderer.stop()
	renderer.stop()
	assert_equal(port.listener_count(), 0)
	assert_equal(host.get_child_count(), 0)
	host.free()


func test_an_event_after_stop_calls_no_view() -> void:
	var host := _host()
	var view := RectView.new()
	var port := FakePort.new({"store": _store([])})
	var renderer := Renderer.new(port, _table(view), host, _size)
	renderer.stop()
	port.apply(_store([_entity("e1", {CT: {}})]))
	assert_equal(view.creates, 0)
	assert_equal(view.updates.size(), 0)
	assert_equal(host.get_child_count(), 0)
	assert_equal(renderer.errors, [])
	host.free()


func test_the_port_has_a_listener_while_running_and_none_after_stop_and_stays_open() -> void:
	var host := _host()
	var port := FakePort.new({"store": _store([])})
	var renderer := Renderer.new(port, {}, host, _size)
	assert_equal(port.listener_count(), 1)
	renderer.stop()
	assert_equal(port.listener_count(), 0)
	assert_true(not port.closed, "the port is not closed")
	host.free()


func test_the_viewport_size_comes_from_the_callable_at_each_update() -> void:
	var host := _host()
	var view := RectView.new()
	var size := [Vector2(640, 360)]
	var port := FakePort.new({"store": _store([_entity("e1", {CT: {}})])})
	var renderer := Renderer.new(port, _table(view), host, func() -> Vector2: return size[0])
	size[0] = Vector2(320, 180)
	port.apply(_store([_entity("e1", {CT: {COLOR: "x"}})]))
	assert_equal(view.updates[0]["viewport"], Vector2(640, 360))
	assert_equal(view.updates[1]["viewport"], Vector2(320, 180))
	renderer.stop()
	host.free()


func _warning_line(name: String, field: String) -> String:
	return "wishem: the sidecar Box.view.json: the prop \"%s\" names the field %s, which the component type %s does not have. The prop has no value." % [name, field, CT]


func _box_table(view: Object, props: Dictionary = {"color": COLOR}) -> Dictionary:
	var table: Dictionary = Views.collect_from("res://tests/views/ok", ["Box.view.json"])["views"]
	table[CT]["view"] = view
	table[CT]["props"] = props
	return table


func test_warns_for_a_name_whose_field_does_not_exist_and_draws() -> void:
	var host := _host()
	var view := RectView.new()
	var map := {"color": COLOR, "gone": "fld_gone"}
	var port := FakePort.new({"store": _store([_entity("e1", {CT: {COLOR: "#111111"}})])})
	var renderer := Renderer.new(port, _box_table(view, map), host, _size)
	var line := _warning_line("gone", "fld_gone")
	assert_equal(renderer.warnings, [line])
	assert_equal(view.updates[0]["props"], {"color": "#111111"})
	port.apply(_store([_entity("e1", {CT: {COLOR: "#222222"}})]))
	assert_equal(renderer.warnings, [line], "a changed value writes no line")
	var three_fields := {"id": CT, "label": "Thing", "fields": [{"id": COLOR, "label": "Color", "type": "string"}, {"id": "fld_gone", "label": "Gone", "type": "string"}]}
	port.apply(_store([_entity("e1", {CT: {COLOR: "#222222"}})], [three_fields]))
	assert_equal(renderer.warnings, [line], "a definition with no problem writes no line")
	port.apply(_store([_entity("e1", {CT: {COLOR: "#222222"}})]))
	assert_equal(renderer.warnings, [line, line], "the problem again writes the line again")
	renderer.stop()
	host.free()


func test_warns_sorted_by_name_and_a_new_renderer_writes_the_lines_again() -> void:
	var host := _host()
	var map := {"color": COLOR, "zeta": "fld_z", "alpha": "fld_a"}
	var store := _store([_entity("e1", {CT: {COLOR: "#111111"}})])
	var first := Renderer.new(FakePort.new({"store": store}), _box_table(RectView.new(), map), host, _size)
	var lines := [_warning_line("alpha", "fld_a"), _warning_line("zeta", "fld_z")]
	assert_equal(first.warnings, lines)
	first.stop()
	var second := Renderer.new(FakePort.new({"store": store}), _box_table(RectView.new(), map), host, _size)
	assert_equal(second.warnings, lines)
	second.stop()
	host.free()


func test_warns_for_a_component_type_with_no_component() -> void:
	var host := _host()
	var port := FakePort.new({"store": _store([], [_definition()])})
	var renderer := Renderer.new(port, _box_table(RectView.new(), {"gone": "fld_gone"}), host, _size)
	assert_equal(renderer.warnings, [_warning_line("gone", "fld_gone")])
	renderer.stop()
	host.free()


func test_a_new_label_keeps_the_prop_and_writes_no_warning() -> void:
	var host := _host()
	var view := RectView.new()
	var port := FakePort.new({"store": _store([_entity("e1", {CT: {COLOR: "#111111"}})])})
	var renderer := Renderer.new(port, _table(view), host, _size)
	for label in ["???", "2nd line", "Hue"]:
		var definition := {"id": CT, "label": "Thing", "fields": [{"id": COLOR, "label": label, "type": "string"}]}
		port.apply(_store([_entity("e1", {CT: {COLOR: "#111111"}})], [definition]))
		assert_equal(view.updates.back()["props"], {"color": "#111111"}, label)
	assert_equal(renderer.warnings, [])
	renderer.stop()
	host.free()


func test_a_field_that_the_map_does_not_name_gives_no_prop() -> void:
	var host := _host()
	var view := RectView.new()
	var definition := {"id": CT, "label": "Thing", "fields": [{"id": COLOR, "label": "Color", "type": "string"}, {"id": "fld_other", "label": "Other", "type": "string"}]}
	var port := FakePort.new({"store": _store([_entity("e1", {CT: {COLOR: "#111111", "fld_other": "x"}})], [definition])})
	var renderer := Renderer.new(port, _table(view), host, _size)
	assert_equal(view.updates[0]["props"], {"color": "#111111"})
	assert_equal(renderer.warnings, [])
	renderer.stop()
	host.free()


func test_writes_no_warning_for_a_model_with_no_problem() -> void:
	var host := _host()
	var port := FakePort.new({"store": _store([_entity("e1", {CT: {COLOR: "#112233"}})])})
	var renderer := Renderer.new(port, _table(RectView.new()), host, _size)
	assert_equal(renderer.warnings, [])
	renderer.stop()
	host.free()


func test_warns_for_a_sidecar_with_no_definition_and_draws_the_other_views() -> void:
	var host := _host()
	var table: Dictionary = Views.collect_from("res://tests/views/ok", ["Box.view.json", "Ring.view.json"])["views"]
	var port := FakePort.new({"store": _store([_entity("e1", {OTHER: {COLOR: "a"}})], [_definition(OTHER)])})
	var renderer := Renderer.new(port, table, host, _size)
	var line := "wishem: the sidecar Box.view.json names the component type %s, which no definition has. No view is drawn for it." % CT
	assert_equal(renderer.warnings, [line])
	assert_equal(_children(host).size(), 1)
	port.apply(_store([_entity("e1", {OTHER: {COLOR: "b"}})], [_definition(OTHER)]))
	assert_equal(renderer.warnings, [line], "a changed value writes no line")
	port.apply(_store([_entity("e1", {OTHER: {COLOR: "b"}, CT: {COLOR: "c"}})], [_definition(OTHER), _definition(CT, "Color")]))
	assert_equal(renderer.warnings, [line], "a new definition writes no line")
	assert_equal(_children(host).size(), 2)
	renderer.stop()
	host.free()


func test_an_asset_with_a_component_that_has_a_view_makes_no_node() -> void:
	var host := _host()
	var view := RectView.new()
	var store := _store([_entity("e1", {CT: {COLOR: "#111111"}})])
	store["assets"] = [{"id": "a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f", "enabled": true, "components": [_rect("c_asset", "#222222")]}]
	var port := FakePort.new({"store": store})
	var renderer := Renderer.new(port, _table(view), host, _size)
	assert_equal(_children(host).size(), 1)
	assert_equal(view.creates, 1)
	assert_equal(view.updates[0]["props"], {"color": "#111111"})
	assert_equal(renderer.errors.size(), 0)
	renderer.stop()
	host.free()
