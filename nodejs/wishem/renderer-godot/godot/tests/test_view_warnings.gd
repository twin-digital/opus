extends "res://tests/check.gd"

const ViewWarnings = preload("res://wishem/view_warnings.gd")
const CT1 := "ct_00000000-0000-4000-8000-000000000001"


func _definition(labels: Array) -> Dictionary:
	var fields: Array = []
	for index in labels.size():
		fields.append({"id": "fld_%d" % index, "label": labels[index], "type": "string"})
	return {"id": CT1, "label": "Thing", "fields": fields}


func _table(props: Dictionary = {}) -> Dictionary:
	return {CT1: {"sidecar": "A.view.json", "view": RefCounted.new(), "props": props}}


func _not_defined(name: String, field: String) -> Dictionary:
	return {"kind": "field-not-defined", "sidecar": "A.view.json", "componentType": CT1, "name": name, "fields": [field]}


func test_gives_a_warning_for_a_name_whose_field_does_not_exist() -> void:
	var warnings := ViewWarnings.view_warnings(_table({"title": "fld_0", "gone": "fld_9"}), [_definition(["Title"])])
	assert_equal(warnings, [_not_defined("gone", "fld_9")])


func test_sorts_the_warnings_by_name() -> void:
	var warnings := ViewWarnings.view_warnings(_table({"b": "fld_8", "a": "fld_9"}), [_definition(["x"])])
	assert_equal(warnings, [_not_defined("a", "fld_9"), _not_defined("b", "fld_8")])


func test_gives_no_warning_for_labels() -> void:
	var table := _table({"color": "fld_0"})
	assert_equal(ViewWarnings.view_warnings(table, [_definition(["Max health", "max-health"])]), [])
	assert_equal(ViewWarnings.view_warnings(table, [_definition(["???", "--"])]), [])
	assert_equal(ViewWarnings.view_warnings(table, [_definition(["color", "Color", "2nd line"])]), [])


func test_gives_a_warning_for_a_view_with_no_definition() -> void:
	assert_equal(ViewWarnings.view_warnings(_table(), []), [{"kind": "component-type-not-defined", "sidecar": "A.view.json", "componentType": CT1}])


func test_sorts_the_warning_of_a_missing_definition_before_a_later_sidecar() -> void:
	var table := {
		"ct_b": {"sidecar": "B.view.json", "view": RefCounted.new(), "props": {"gone": "fld_9"}},
		CT1: {"sidecar": "A.view.json", "view": RefCounted.new(), "props": {}},
	}
	var definition := _definition(["x"])
	definition["id"] = "ct_b"
	var warnings := ViewWarnings.view_warnings(table, [definition])
	assert_equal(warnings.size(), 2)
	assert_equal(warnings[0]["kind"], "component-type-not-defined")
	assert_equal(warnings[0]["sidecar"], "A.view.json")
	assert_equal(warnings[1]["kind"], "field-not-defined")
	assert_equal(warnings[1]["sidecar"], "B.view.json")


func test_sorts_by_component_type_for_one_sidecar() -> void:
	var table := {
		"ct_b": {"sidecar": "A.view.json", "view": RefCounted.new(), "props": {}},
		"ct_a": {"sidecar": "A.view.json", "view": RefCounted.new(), "props": {}},
	}
	var warnings := ViewWarnings.view_warnings(table, [])
	assert_equal(warnings.map(func(warning: Dictionary) -> String: return warning["componentType"]), ["ct_a", "ct_b"])


func test_sorts_by_sidecar_before_component_type() -> void:
	var table := {
		"ct_a": {"sidecar": "B.view.json", "view": RefCounted.new(), "props": {}},
		"ct_b": {"sidecar": "A.view.json", "view": RefCounted.new(), "props": {}},
	}
	var warnings := ViewWarnings.view_warnings(table, [])
	assert_equal(warnings.map(func(warning: Dictionary) -> String: return warning["componentType"]), ["ct_b", "ct_a"])


func test_describes_the_warning_of_a_missing_definition() -> void:
	var warnings := ViewWarnings.view_warnings(_table(), [])
	assert_equal(
		ViewWarnings.describe_warning(warnings[0]),
		"wishem: the sidecar A.view.json names the component type %s, which no definition has. No view is drawn for it." % CT1,
	)


func test_describes_the_warning_of_a_name_whose_field_does_not_exist() -> void:
	var warnings := ViewWarnings.view_warnings(_table({"subtitle": "fld_9"}), [_definition(["x"])])
	assert_equal(
		ViewWarnings.describe_warning(warnings[0]),
		"wishem: the sidecar A.view.json: the prop \"subtitle\" names the field fld_9, which the component type %s does not have. The prop has no value." % CT1,
	)
