extends RefCounted
## Applies a patch of the link (`hub/LINK.md`, "A patch"). Static functions with no state.

const Messages = preload("res://wishem/link_messages.gd")
const KEYS: Array[String] = ["n", "d", "p", "s"]

static var _index_pattern := RegEx.create_from_string("^(0|[1-9][0-9]*)")


## Gives `{ "ok": true, "value": ... }`, or `{ "ok": false }` for a patch that does not apply to `value`.
## Does not change `value`. Each dictionary and array with no change stays the same object.
##
##     apply({"x": 1, "y": 2}, {"s": {"x": 5}})  # {"ok": true, "value": {"x": 5, "y": 2}}
static func apply(value: Variant, patch: Variant) -> Dictionary:
	if not _is_patch(patch):
		return {"ok": false}
	if typeof(value) == TYPE_ARRAY:
		return _apply_to_array(value, patch)
	if typeof(value) == TYPE_DICTIONARY:
		return _apply_to_dictionary(value, patch)
	return {"ok": false}


static func _is_patch(value: Variant) -> bool:
	if typeof(value) != TYPE_DICTIONARY:
		return false
	var patch: Dictionary = value
	if patch.is_empty() or not patch.keys().all(func(key: Variant) -> bool: return KEYS.has(key)):
		return false
	if patch.has("n") and Messages.as_int(patch["n"]) == null:
		return false
	for key: String in ["p", "s"]:
		if patch.has(key) and typeof(patch[key]) != TYPE_DICTIONARY:
			return false
	return _names_each_key_once(patch)


## `d` is a list of texts, and no key is two times in `d`, `p`, and `s`.
static func _names_each_key_once(patch: Dictionary) -> bool:
	var removed: Variant = patch.get("d", [])
	if typeof(removed) != TYPE_ARRAY:
		return false
	var named := {}
	for key: Variant in removed:
		if typeof(key) != TYPE_STRING or named.has(key):
			return false
		named[key] = true
	for group: String in ["p", "s"]:
		for key: Variant in patch.get(group, {}):
			if named.has(key):
				return false
			named[key] = true
	return true


## Gives the index that the text names, or -1 when it names no index below `limit`.
static func _index(key: String, limit: int) -> int:
	var found := _index_pattern.search(key)
	# An index of more than 16 digits is above each length, and can overflow `to_int`.
	if found == null or found.get_string() != key or key.length() > 16:
		return -1
	var index := key.to_int()
	return index if index < limit else -1


static func _apply_to_array(target: Array, patch: Dictionary) -> Dictionary:
	if patch.has("d"):
		return {"ok": false}
	var length: int = Messages.as_int(patch["n"]) if patch.has("n") else target.size()
	var values: Dictionary = patch.get("s", {})
	var filled := 0
	for key: String in values:
		var index := _index(key, length)
		if index < 0:
			return {"ok": false}
		if index >= target.size():
			filled += 1
	# The count finds a hole before `resize` to `n`, which can be very large.
	if filled != maxi(0, length - target.size()):
		return {"ok": false}
	var next := target.slice(0, length)
	next.resize(length)
	var patches: Dictionary = patch.get("p", {})
	for key: String in patches:
		var index := _index(key, mini(length, target.size()))
		if index < 0:
			return {"ok": false}
		var child := apply(next[index], patches[key])
		if not child["ok"]:
			return {"ok": false}
		next[index] = child["value"]
	for key: String in values:
		next[_index(key, length)] = values[key]
	return {"ok": true, "value": next}


static func _apply_to_dictionary(target: Dictionary, patch: Dictionary) -> Dictionary:
	if patch.has("n"):
		return {"ok": false}
	var removed: Array = patch.get("d", [])
	var patches: Dictionary = patch.get("p", {})
	if not target.has_all(removed) or not target.has_all(patches.keys()):
		return {"ok": false}
	var next := target.duplicate()
	for key: String in removed:
		next.erase(key)
	for key: String in patches:
		var child := apply(next[key], patches[key])
		if not child["ok"]:
			return {"ok": false}
		next[key] = child["value"]
	next.merge(patch.get("s", {}), true)
	return {"ok": true, "value": next}
