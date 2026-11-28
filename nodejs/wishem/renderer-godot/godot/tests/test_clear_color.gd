extends "res://tests/check.gd"

const Views = preload("res://wishem/views.gd")
const Renderer = preload("res://wishem/renderer.gd")
const FakePort = preload("res://tests/fake_port.gd")
const ClearColor = preload("res://views/ClearColor.gd")
const TYPE := "ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512"
const FIELD := "fld_694d6cb2-97e8-444e-961e-aa76744837fb"


func _updated(color: Variant, viewport: Vector2 = Vector2(640, 360)) -> ColorRect:
	var view := ClearColor.new()
	var node: ColorRect = view.create()
	view.update(node, {} if color == null else {"color": color}, viewport)
	return node


func _store(color: String) -> Dictionary:
	var definition := {"id": TYPE, "label": "Clear color", "fields": [{"id": FIELD, "label": "Color", "type": "string"}]}
	return {"definitions": [definition], "entities": [{"id": "e1", "enabled": true, "components": [{"id": "c1", "type": TYPE, "enabled": true, "fields": {FIELD: color}}]}]}


func test_the_sidecar_attaches_the_view_to_the_component_type() -> void:
	var result := Views.collect_views("res://views")
	assert_equal(result["errors"], [])
	assert_equal(result["views"].keys(), [TYPE])
	assert_equal(result["views"][TYPE]["sidecar"], "ClearColor.view.json")
	assert_equal(result["views"][TYPE]["props"], {"color": FIELD})


func test_create_makes_a_color_rect() -> void:
	var node: Node = ClearColor.new().create()
	assert_true(node is ColorRect, "the node is a ColorRect")
	node.free()


func test_a_color_gives_a_visible_node_that_covers_the_viewport() -> void:
	var node := _updated("#b91c1c")
	assert_true(node.visible, "visible")
	assert_equal(node.position, Vector2.ZERO)
	assert_equal(node.size, Vector2(640, 360))
	assert_equal(node.color, Color.html("#b91c1c"))
	node.free()


func test_each_case_of_the_table_gives_a_visible_node_with_its_color() -> void:
	var cases: Array = JSON.parse_string(FileAccess.get_file_as_string("res://tests/fixtures/color-cases.json"))
	assert_true(cases.size() > 0, "the table has cases")
	for item: Dictionary in cases:
		var viewport := Vector2(640, 360)
		var node := _updated(item["value"] if item.has("value") else null, viewport)
		var name: String = item["name"]
		var expected := Color.html(item["color"])
		assert_true(node.visible, "visible: %s" % name)
		assert_equal(node.position, Vector2.ZERO, "position: %s" % name)
		assert_equal(node.size, viewport, "size: %s" % name)
		assert_equal(node.color, expected, "color: %s" % name)
		assert_equal(node.color.a, 1.0, "alpha: %s" % name)
		node.free()


func test_a_new_viewport_size_changes_the_node() -> void:
	var view := ClearColor.new()
	var node: ColorRect = view.create()
	view.update(node, {"color": "#b91c1c"}, Vector2(640, 360))
	view.update(node, {"color": "#b91c1c"}, Vector2(320, 180))
	assert_equal(node.size, Vector2(320, 180))
	assert_equal(node.position, Vector2.ZERO)
	node.free()


func test_a_valid_color_after_a_value_that_is_not_a_color_gives_that_color() -> void:
	var view := ClearColor.new()
	var node: ColorRect = view.create()
	view.update(node, {"color": "not a color"}, Vector2(640, 360))
	view.update(node, {"color": "#15803d"}, Vector2(640, 360))
	assert_equal(node.color, Color.html("#15803d"))
	node.free()


func test_the_renderer_draws_the_clear_color_and_gives_the_entity_at_a_point() -> void:
	var host := Node.new()
	(Engine.get_main_loop() as SceneTree).root.add_child(host)
	var views: Dictionary = Views.collect_views("res://views")["views"]
	var renderer := Renderer.new(FakePort.new({"store": _store("#b91c1c")}), views, host, func() -> Vector2: return Vector2(640, 360))
	assert_equal(host.get_child(0).get_child_count(), 1)
	assert_equal(renderer.entity_at(Vector2(10, 10)), {"entity": "e1", "component": "c1", "componentType": TYPE})
	assert_equal((host.get_child(0).get_child(0) as ColorRect).color, Color.html("#b91c1c"))
	assert_equal(renderer.warnings, [])
	assert_equal(renderer.entity_at(Vector2(700, 10)), {})
	renderer.stop()
	host.free()
