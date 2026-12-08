extends "res://tests/check.gd"

const LinkPatch = preload("res://wishem/link_patch.gd")
const FIXTURE := "res://tests/fixtures/patch-examples.json"


func _fixture(key: String) -> Array:
	return JSON.parse_string(FileAccess.get_file_as_string(FIXTURE))[key]


## The JSON text with the keys in their order.
func _text(value: Variant) -> String:
	return JSON.stringify(value, "", false)


func _assert_applies(before: String, patch: String, after: String) -> void:
	var result := LinkPatch.apply(JSON.parse_string(before), JSON.parse_string(patch))
	assert_true(result["ok"], patch)
	assert_equal(_text(result.get("value")), _text(JSON.parse_string(after)), patch)


func _assert_refused(before: Variant, patch: Variant, message: String) -> void:
	var text := _text(before)
	assert_equal(LinkPatch.apply(before, patch), {"ok": false}, message)
	assert_equal(_text(before), text, message)


func test_each_patch_example_gives_the_state_after() -> void:
	var items := _fixture("patchExamples")
	assert_true(items.size() > 10, "the fixture has the examples")
	for item: Dictionary in items:
		var before := _text(item["before"])
		var result := LinkPatch.apply(item["before"], item["patch"])
		assert_true(result["ok"], item["name"])
		assert_equal(_text(result.get("value")), _text(item["after"]), item["name"])
		assert_equal(_text(item["before"]), before, item["name"])


func test_each_malformed_patch_example_is_refused() -> void:
	var items := _fixture("malformedPatches")
	assert_true(items.size() > 20, "the fixture has the examples")
	for item: Dictionary in items:
		_assert_refused(item["before"], item["patch"], item["name"])


func test_a_length_that_is_a_floating_point_number() -> void:
	_assert_applies('{"log":["a","b"]}', '{"p":{"log":{"n":3.0,"s":{"2":"c"}}}}', '{"log":["a","b","c"]}')


func test_a_value_that_is_not_a_number_is_not_a_length() -> void:
	for n: Variant in [null, "1", true, [1]]:
		_assert_refused([1], {"n": n}, str(n))


func test_a_list_of_removed_keys_that_is_null_is_refused() -> void:
	_assert_refused({"a": 1}, {"d": null}, "d")


func test_an_index_with_a_line_end_is_refused() -> void:
	_assert_refused([1, 2], {"s": {"1\n": 3}}, "line end")


func test_an_index_with_very_many_digits_is_refused() -> void:
	_assert_refused([1, 2], {"s": {"99999999999999999999999": 3}}, "digits")


func test_an_index_that_is_not_a_number_is_refused() -> void:
	for key: String in ["", "a", "1.0", " 1", "-0"]:
		_assert_refused([1, 2], {"s": {key: 3}}, "'%s'" % key)


func test_a_very_large_length_with_no_values_is_refused() -> void:
	_assert_refused([1], {"n": 9007199254740991}, "n")


func test_a_bad_patch_of_a_child_refuses_the_full_patch() -> void:
	_assert_refused({"a": [1], "b": [2]}, {"p": {"a": {"s": {"0": 5}}, "b": {"x": 1}}}, "child")


func test_each_value_with_no_change_stays_the_same_object() -> void:
	var before: Dictionary = JSON.parse_string('{"entities":[{"fields":{"x":1},"tags":[1]},{"fields":{"x":2}}],"other":{}}')
	var text := _text(before)
	var patch := {"p": {"entities": {"p": {"0": {"p": {"fields": {"s": {"x": 5}}}}}}}}
	var after: Dictionary = LinkPatch.apply(before, patch)["value"]
	assert_true(not is_same(after, before), "root")
	assert_true(not is_same(after["entities"], before["entities"]), "list")
	assert_true(not is_same(after["entities"][0], before["entities"][0]), "changed entity")
	assert_true(is_same(after["entities"][0]["tags"], before["entities"][0]["tags"]), "tags")
	assert_true(is_same(after["entities"][1], before["entities"][1]), "other entity")
	assert_true(is_same(after["other"], before["other"]), "other")
	assert_equal(_text(before), text)


func test_a_patch_changes_no_array_that_a_reader_holds() -> void:
	var before: Array = [1, [2, 3], 4]
	var inner: Array = before[1]
	var result := LinkPatch.apply(before, {"n": 2, "p": {"1": {"n": 3, "s": {"2": 9}}}, "s": {"0": 7}})
	assert_equal(result.get("value"), [7, [2, 3, 9]])
	assert_equal(before, [1, [2, 3], 4])
	assert_equal(inner, [2, 3])
