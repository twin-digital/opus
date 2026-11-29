extends "res://tests/check.gd"

const Views = preload("res://wishem/views.gd")
const CT1 := "ct_00000000-0000-4000-8000-000000000001"
const CT2 := "ct_00000000-0000-4000-8000-000000000002"
const FOLDER := "res://tests/views/"


const RING_VIEW := """extends RefCounted


func create() -> Node:
	return Node.new()


func update(_node: Node, _props: Dictionary, _viewport: Vector2) -> void:
	pass
"""


func _write(path: String, text: String) -> void:
	var file := FileAccess.open(path, FileAccess.WRITE)
	file.store_string(text)
	file.close()


func _remove_folder(folder: String) -> void:
	for name in DirAccess.get_files_at(folder):
		DirAccess.remove_absolute(folder.path_join(name))
	DirAccess.remove_absolute(folder)


func _definition(labels: Array) -> Dictionary:
	var fields: Array = []
	for index in labels.size():
		fields.append({"id": "fld_%d" % index, "label": labels[index], "type": "string"})
	return {"id": CT1, "label": "Thing", "fields": fields}


func _errors_mention(result: Dictionary, file: String) -> bool:
	for error: String in result["errors"]:
		if error.contains(file):
			return true
	return false


func test_props_gives_one_prop_for_each_name_of_the_map() -> void:
	var map := {"maxHealth": "fld_0", "title": "fld_1"}
	var component := {"fld_0": "10", "fld_1": "x"}
	assert_equal(Views.props(map, _definition(["Max health", "title"]), component), {"maxHealth": "10", "title": "x"})


func test_props_keep_the_name_of_the_map_after_a_new_label() -> void:
	var map := {"title": "fld_0"}
	assert_equal(Views.props(map, _definition(["???"]), {"fld_0": "x"}), {"title": "x"})
	assert_equal(Views.props(map, _definition(["2nd line"]), {"fld_0": "x"}), {"title": "x"})


func test_props_gives_an_array_of_the_ids_for_a_reference_list() -> void:
	var definition := {"id": CT1, "label": "Deck", "fields": [{"id": "fld_cards", "label": "Cards", "type": "reference-list"}]}
	var map := {"cards": "fld_cards"}
	assert_equal(Views.props(map, definition, {"fld_cards": ["e_goat", "e_owl"]}), {"cards": ["e_goat", "e_owl"]})
	assert_equal(Views.props(map, definition, {"fld_cards": []}), {"cards": []})
	assert_true(Views.props(map, definition, {"fld_cards": []})["cards"] is Array, "an Array")


func test_props_gives_the_string_of_an_asset_field_and_of_a_bytes_field() -> void:
	var definition := {"id": CT1, "label": "Picture", "fields": [
		{"id": "fld_image", "label": "Image", "type": "asset", "requires": CT2},
		{"id": "fld_data", "label": "Data", "type": "bytes", "accept": ["image/*"]},
	]}
	var map := {"image": "fld_image", "data": "fld_data"}
	var hash := "sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
	var props := Views.props(map, definition, {"fld_image": "a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f", "fld_data": hash})
	assert_equal(props, {"image": "a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f", "data": hash})
	assert_true(props["image"] is String, "a String")


func test_props_gives_the_string_of_a_component_field() -> void:
	var definition := {"id": CT1, "label": "Link", "fields": [
		{"id": "fld_target", "label": "Target", "type": "component"},
	]}
	var target := "c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a"
	var props := Views.props({"target": "fld_target"}, definition, {"fld_target": target})
	assert_equal(props, {"target": target})
	assert_true(props["target"] is String, "a String")


func test_props_gives_no_prop_for_a_field_that_the_map_does_not_name() -> void:
	var props := Views.props({"title": "fld_1"}, _definition(["Max health", "title"]), {"fld_0": "10", "fld_1": "x"})
	assert_equal(props, {"title": "x"})
	assert_true(not props.has("maxHealth"), "no key for the field that the map does not name")


func test_props_gives_no_prop_for_a_field_with_no_value() -> void:
	var props := Views.props({"maxHealth": "fld_0", "title": "fld_1"}, _definition(["Max health", "title"]), {"fld_1": "x"})
	assert_equal(props, {"title": "x"})
	assert_true(not props.has("maxHealth"), "no key for the field with no value")


func test_props_gives_the_value_of_the_field_to_two_names() -> void:
	var props := Views.props({"first": "fld_0", "second": "fld_0"}, _definition(["a"]), {"fld_0": "v"})
	assert_equal(props, {"first": "v", "second": "v"})


func test_props_gives_no_prop_for_a_name_whose_field_does_not_exist() -> void:
	assert_equal(Views.props({"gone": "fld_9", "title": "fld_0"}, _definition(["title"]), {"fld_0": "x", "fld_9": "y"}), {"title": "x"})


func test_map_problems_gives_a_problem_for_each_name_whose_field_does_not_exist() -> void:
	var map := {"b": "fld_8", "title": "fld_0", "a": "fld_9"}
	assert_equal(Views.map_problems(map, _definition(["title"])), [
		{"kind": "field-not-defined", "name": "b", "field": "fld_8"},
		{"kind": "field-not-defined", "name": "a", "field": "fld_9"},
	])
	assert_equal(Views.map_problems({"title": "fld_0"}, _definition(["title"])), [])


func test_collect_views_attaches_a_view_by_its_sidecar() -> void:
	var result := Views.collect_views(FOLDER + "ok")
	assert_equal(result["errors"], [])
	assert_equal(result["views"].keys(), [CT1, CT2])
	var entry: Dictionary = result["views"][CT1]
	assert_equal(entry["sidecar"], "Box.view.json")
	assert_true(entry["view"].has_method("create") and entry["view"].has_method("update"), "the view is an instance with both functions")
	assert_equal(result["views"][CT2]["sidecar"], "Ring.view.json")


func test_collect_views_ignores_a_sidecar_of_another_kind() -> void:
	var result := Views.collect_views(FOLDER + "other_kind")
	assert_equal(result["views"], {})
	assert_equal(result["errors"], [])


func test_collect_views_reports_a_missing_view_file_and_keeps_the_other_views() -> void:
	var result := Views.collect_views(FOLDER + "missing")
	assert_equal(result["errors"].size(), 1)
	assert_true(_errors_mention(result, "Box.view.json"), "the error names Box.view.json")
	assert_equal(result["views"].keys(), [CT2])


func test_collect_views_reports_a_sidecar_that_is_not_json() -> void:
	var folder := "user://wishem-test-bad-json"
	DirAccess.make_dir_recursive_absolute(folder)
	_write(folder + "/Box.view.json", "{ not json")
	_write(folder + "/Ring.view.json", '{ "kind": "godot", "componentType": "%s", "props": {} }' % CT2)
	_write(folder + "/Ring.gd", RING_VIEW)
	var result := Views.collect_views(folder)
	_remove_folder(folder)
	assert_equal(result["errors"].size(), 1)
	assert_true(_errors_mention(result, "Box.view.json"), "the error names Box.view.json")
	assert_equal(result["views"].keys(), [CT2])


func test_collect_views_reports_a_sidecar_with_no_text_component_type() -> void:
	var result := Views.collect_views(FOLDER + "no_type")
	assert_equal(result["errors"].size(), 2)
	assert_true(_errors_mention(result, "Box.view.json"), "the error names Box.view.json")
	assert_true(_errors_mention(result, "Count.view.json"), "the error names Count.view.json")
	assert_equal(result["views"].keys(), [CT2])


func test_collect_views_reports_a_view_with_no_create() -> void:
	var result := Views.collect_views(FOLDER + "no_create")
	assert_equal(result["views"], {})
	assert_equal(result["errors"].size(), 1)
	assert_true(_errors_mention(result, "Box.gd"), "the error names Box.gd")


func test_collect_views_reports_a_view_with_no_update() -> void:
	var result := Views.collect_views(FOLDER + "no_update")
	assert_equal(result["views"], {})
	assert_equal(result["errors"].size(), 1)
	assert_true(_errors_mention(result, "Box.gd"), "the error names Box.gd")


func test_collect_views_reports_two_sidecars_with_one_component_type() -> void:
	var result := Views.collect_views(FOLDER + "duplicate")
	assert_equal(result["errors"].size(), 1)
	assert_true(_errors_mention(result, "Alpha.view.json") and _errors_mention(result, "Beta.view.json"), "the error names both sidecars")
	assert_true(result["errors"][0].contains(CT1), "the error names the component type")
	assert_equal(result["views"].keys(), [CT2])


func test_collect_views_gives_an_error_for_a_folder_that_does_not_open() -> void:
	var result := Views.collect_views(FOLDER + "nothing_here")
	assert_equal(result["views"], {})
	assert_equal(result["errors"].size(), 1)


func test_the_order_of_the_files_does_not_change_the_table() -> void:
	var forward := Views.collect_from(FOLDER + "duplicate", ["Alpha.view.json", "Beta.view.json", "Gamma.view.json"])
	var backward := Views.collect_from(FOLDER + "duplicate", ["Gamma.view.json", "Beta.view.json", "Alpha.view.json"])
	assert_equal(backward["errors"], forward["errors"])
	assert_equal(backward["views"].keys(), forward["views"].keys())
	assert_equal(backward["views"][CT2]["sidecar"], "Gamma.view.json")


func test_collect_views_gives_the_prop_map_of_each_view() -> void:
	var result := Views.collect_views(FOLDER + "ok")
	assert_equal(result["views"][CT1]["props"], {"color": "fld_color"})
	assert_equal(result["views"][CT2]["props"], {"color": "fld_color"})


func test_collect_views_reports_a_sidecar_with_no_prop_map_and_draws_no_view_for_it() -> void:
	var result := Views.collect_views(FOLDER + "no_props")
	assert_equal(result["views"], {})
	assert_equal(result["errors"], ["wishem: the sidecar Box.view.json has no prop map. Run the generator to write it. No view is drawn."])


func test_collect_views_reports_a_prop_map_that_is_not_a_map_of_names_to_text() -> void:
	var folder := "user://wishem-test-bad-map"
	DirAccess.make_dir_recursive_absolute(folder)
	var bad_maps := ["7", "[]", "null", '{ "color": 7 }', '{ "2nd": "fld_0" }', '{ "max_health": "fld_0" }', '{ "": "fld_0" }']
	var names := ["Box", "Ring", "Gamma", "Delta", "Eps", "Zeta", "Eta"]
	for index in bad_maps.size():
		_write(folder + "/%s.view.json" % names[index], '{ "kind": "godot", "componentType": "%s", "props": %s }' % [CT1, bad_maps[index]])
		_write(folder + "/%s.gd" % names[index], RING_VIEW)
	_write(folder + "/Good.view.json", '{ "kind": "godot", "componentType": "%s", "props": {} }' % CT2)
	_write(folder + "/Good.gd", RING_VIEW)
	var result := Views.collect_views(folder)
	_remove_folder(folder)
	assert_equal(result["views"].keys(), [CT2])
	assert_equal(result["errors"].size(), bad_maps.size())
	for index in bad_maps.size():
		var expected := "wishem: the sidecar %s.view.json has an entry \"props\" that is not a map from names to field IDs. No view is drawn." % names[index]
		assert_true(result["errors"].has(expected), "error for %s" % bad_maps[index])


func test_collect_views_accepts_the_names_that_a_react_sidecar_cannot_have() -> void:
	var folder := "user://wishem-test-reserved"
	DirAccess.make_dir_recursive_absolute(folder)
	_write(folder + "/Box.view.json", '{ "kind": "godot", "componentType": "%s", "props": { "key": "fld_0", "wishem": "fld_1" } }' % CT1)
	_write(folder + "/Box.gd", RING_VIEW)
	var result := Views.collect_views(folder)
	_remove_folder(folder)
	assert_equal(result["errors"], [])
	assert_equal(result["views"][CT1]["props"], {"key": "fld_0", "wishem": "fld_1"})


func test_collect_views_ignores_a_bad_prop_map_of_another_kind() -> void:
	var folder := "user://wishem-test-other-map"
	DirAccess.make_dir_recursive_absolute(folder)
	_write(folder + "/Box.view.json", '{ "kind": "pixi", "componentType": "%s", "props": 7 }' % CT1)
	var result := Views.collect_views(folder)
	_remove_folder(folder)
	assert_equal(result["errors"], [])
	assert_equal(result["views"], {})
