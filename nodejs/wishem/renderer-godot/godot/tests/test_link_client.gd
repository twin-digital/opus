extends "res://tests/check.gd"

const Fake = preload("res://tests/fake_socket.gd")
const ID_PAGE := "^page-[0-9a-f]{16}$"
const ID_CONTROLS := "^page-controls-[0-9a-f]{16}$"
const PATCHES := "res://tests/fixtures/patch-examples.json"

var _closer: RefCounted


func _matches(pattern: String, text: String) -> bool:
	return RegEx.create_from_string(pattern).search(text) != null


func _applied(seq: int, parts: Dictionary = {}, patches: Dictionary = {}, type := "t") -> Dictionary:
	var input := {"seq": seq, "source": "x", "type": type, "payload": null}
	return {"t": "applied", "input": input, "parts": parts, "patches": patches}


func _patch_fixture(key: String) -> Array:
	return JSON.parse_string(FileAccess.get_file_as_string(PATCHES))[key]


## The JSON text with the keys in their order.
func _text(value: Variant) -> String:
	return JSON.stringify(value, "", false)


## Links with `state`, receives `message`, and checks that the client ends the link and keeps its state.
func _assert_message_ends_the_link(state: Dictionary, message: Dictionary, name: String) -> void:
	var h := Fake.Harness.new()
	var ports := h.link({"state": state, "seq": 3})
	var before: Dictionary = ports[0].read()
	var text := _text(before)
	var events: Array = []
	ports[0].subscribe(events.append)
	h.receive(message)
	assert_equal(h.sockets[0].close_count, 1, name)
	assert_equal(h.down_count, 1, name)
	assert_equal(events, [], name)
	assert_equal(h.client.seq(), 3, name)
	assert_true(is_same(ports[0].read(), before), name)
	assert_equal(_text(ports[0].read()), text, name)


func _close_client(_ports: Array) -> void:
	_closer.close()


func test_hello_is_the_first_and_only_message_before_welcome() -> void:
	var h := Fake.Harness.new()
	h.connect_socket()
	h.step(10)
	h.step(10)
	var sent: Array = h.last_socket().sent_messages()
	assert_equal(sent.size(), 1)
	assert_equal(sent[0]["t"], "hello")
	assert_equal(sent[0]["protocol"], 2.0)
	var subsystems: Array = sent[0]["subsystems"]
	assert_equal(subsystems.size(), 2)
	assert_true(_matches(ID_PAGE, subsystems[0]["id"]), "first id")
	assert_equal(subsystems[0]["kind"], "output")
	assert_true(_matches(ID_CONTROLS, subsystems[1]["id"]), "second id")
	assert_equal(subsystems[1]["kind"], "input")


func test_hello_waits_until_the_socket_is_open() -> void:
	var h := Fake.Harness.new()
	h.client.poll(0)
	h.client.poll(1)
	assert_equal(h.last_socket().sent.size(), 0)
	assert_equal(h.last_socket().urls, ["ws://127.0.0.1:4749/link"])


func test_hello_sends_the_protocol_as_an_integer() -> void:
	var h := Fake.Harness.new()
	h.connect_socket()
	assert_true(h.last_socket().sent[0].contains('"protocol":2,'), h.last_socket().sent[0])


func test_linked_comes_after_welcome_and_not_before() -> void:
	var h := Fake.Harness.new()
	h.connect_socket()
	assert_equal(h.linked_events.size(), 0)
	h.welcome()
	assert_equal(h.linked_events.size(), 1)
	var ports: Array = h.linked_events[0]
	assert_equal(ports.size(), 2)
	assert_equal(ports[0].read(), {"counter": {"count": 6.0}, "time": {"ms": 0.0}})


func test_the_inbound_buffer_is_4_mib_before_the_connection() -> void:
	var h := Fake.Harness.new()
	h.client.poll(0)
	assert_equal(h.last_socket().buffer_at_connect, 4194304)


func test_a_welcome_with_a_state_of_1_mib_gives_linked() -> void:
	var h := Fake.Harness.new()
	h.connect_socket()
	var big := "x".repeat(1024 * 1024)
	h.welcome({"state": {"store": {"blob": big}}})
	assert_equal(h.linked_events.size(), 1)
	assert_equal(h.linked_events[0][0].read()["store"]["blob"].length(), 1024 * 1024)


func test_a_gap_in_the_sequence_closes_the_socket_and_gives_down_once() -> void:
	var h := Fake.Harness.new()
	h.link({"seq": 3})
	h.receive(_applied(4))
	h.receive(_applied(6))
	assert_equal(h.sockets[0].close_count, 1)
	assert_equal(h.down_count, 1)
	h.step(500)
	assert_equal(h.sockets.size(), 2)


func test_a_first_message_that_is_not_welcome_closes_the_socket() -> void:
	var h := Fake.Harness.new()
	h.connect_socket()
	h.receive({"t": "event", "event": "started"})
	assert_equal(h.sockets[0].close_count, 1)
	assert_equal(h.down_count, 1)
	assert_equal(h.linked_events.size(), 0)


func test_a_welcome_with_protocol_1_closes_the_socket() -> void:
	var h := Fake.Harness.new()
	h.connect_socket()
	h.welcome({"protocol": 1})
	assert_equal(h.sockets[0].close_count, 1)
	assert_equal(h.down_count, 1)
	assert_equal(h.linked_events.size(), 0)


func test_a_welcome_with_a_state_that_is_not_an_object_closes_the_socket() -> void:
	var h := Fake.Harness.new()
	h.connect_socket()
	h.welcome({"state": [1]})
	assert_equal(h.sockets[0].close_count, 1)
	assert_equal(h.linked_events.size(), 0)


func test_a_welcome_with_the_status_stopped_closes_the_socket() -> void:
	var h := Fake.Harness.new()
	h.connect_socket()
	h.welcome({"status": "stopped"})
	assert_equal(h.sockets[0].close_count, 1)
	assert_equal(h.linked_events.size(), 0)


func test_a_welcome_with_an_unknown_status_closes_the_socket() -> void:
	var h := Fake.Harness.new()
	h.connect_socket()
	h.welcome({"status": "paused"})
	assert_equal(h.sockets[0].close_count, 1)
	assert_equal(h.linked_events.size(), 0)


func test_a_welcome_with_a_negative_seq_closes_the_socket() -> void:
	var h := Fake.Harness.new()
	h.connect_socket()
	h.welcome({"seq": -1})
	assert_equal(h.sockets[0].close_count, 1)
	assert_equal(h.linked_events.size(), 0)


func test_a_welcome_with_a_fractional_seq_closes_the_socket() -> void:
	var h := Fake.Harness.new()
	h.connect_socket()
	h.welcome({"seq": 1.5})
	assert_equal(h.sockets[0].close_count, 1)
	assert_equal(h.linked_events.size(), 0)


func test_a_message_that_is_not_an_object_closes_the_socket() -> void:
	for text in ["[1]", "garbage", '{"no":"type"}']:
		var h := Fake.Harness.new()
		h.link()
		h.receive(text)
		assert_equal(h.sockets[0].close_count, 1, text)
		assert_equal(h.down_count, 1, text)


func test_a_first_message_that_is_not_an_object_closes_the_socket() -> void:
	var h := Fake.Harness.new()
	h.connect_socket()
	h.receive("[1]")
	assert_equal(h.sockets[0].close_count, 1)
	assert_equal(h.down_count, 1)


func test_an_unknown_type_and_an_unknown_key_change_nothing() -> void:
	var h := Fake.Harness.new()
	var ports := h.link({"seq": 3})
	var before: Dictionary = ports[0].read()
	h.receive({"t": "apply", "parts": {"counter": {"count": 99}}})
	h.receive({"t": "part"})
	h.receive({"t": "something-new", "seq": 99})
	var applied := _applied(4, {"counter": {"count": 8}})
	applied["extra"] = true
	h.receive(applied)
	h.receive(_applied(5))
	assert_equal(h.sockets[0].close_count, 0)
	assert_equal(h.down_count, 0)
	assert_equal(ports[0].read()["counter"], {"count": 8.0})
	assert_equal(before["counter"], {"count": 6.0})


func test_an_event_with_an_unknown_value_closes_the_socket_and_gives_down_once() -> void:
	for event: Variant in ["paused", 5, null]:
		var h := Fake.Harness.new()
		h.link()
		h.receive({"t": "event", "event": event})
		assert_equal(h.sockets[0].close_count, 1, str(event))
		assert_equal(h.down_count, 1, str(event))


func test_a_result_with_neither_result_nor_error_closes_the_socket_and_gives_down_once() -> void:
	var h := Fake.Harness.new()
	h.link()
	h.receive({"t": "result", "request": 1})
	assert_equal(h.sockets[0].close_count, 1)
	assert_equal(h.down_count, 1)


func test_a_result_with_result_and_error_closes_the_socket_and_gives_down_once() -> void:
	var h := Fake.Harness.new()
	var ports := h.link()
	var submission = ports[1].submit({"type": "a"})
	h.receive({"t": "result", "request": 1, "result": {"ok": true, "seq": 4}, "error": "x"})
	assert_equal(h.sockets[0].close_count, 1)
	assert_equal(h.down_count, 1)
	assert_equal(submission.result, {"error": "The link closed."})


func test_a_result_with_no_ok_closes_the_socket_and_gives_down_once() -> void:
	var h := Fake.Harness.new()
	var ports := h.link()
	var submission = ports[1].submit({"type": "a"})
	h.receive({"t": "result", "request": 1, "result": {"seq": 4}})
	assert_equal(h.sockets[0].close_count, 1)
	assert_equal(h.down_count, 1)
	assert_equal(submission.result, {"error": "The link closed."})


func _assert_result_is_malformed(outcome: Variant) -> void:
	var h := Fake.Harness.new()
	var ports := h.link()
	var submission = ports[1].submit({"type": "a"})
	h.receive({"t": "result", "request": 1, "result": outcome})
	assert_equal(h.sockets[0].close_count, 1, str(outcome))
	assert_equal(h.down_count, 1, str(outcome))
	assert_equal(submission.result, {"error": "The link closed."}, str(outcome))


func _assert_result_is_accepted(outcome: Dictionary) -> void:
	var h := Fake.Harness.new()
	var ports := h.link()
	var submission = ports[1].submit({"type": "a"})
	h.receive({"t": "result", "request": 1, "result": outcome})
	assert_equal(h.sockets[0].close_count, 0, str(outcome))
	assert_equal(h.down_count, 0, str(outcome))
	assert_equal(submission.result, outcome, str(outcome))


func test_an_accepted_result_with_a_bad_seq_closes_the_socket_and_gives_down_once() -> void:
	_assert_result_is_malformed({"ok": true})
	_assert_result_is_malformed({"ok": true, "seq": 1.5})
	_assert_result_is_malformed({"ok": true, "seq": -1})
	_assert_result_is_malformed({"ok": true, "seq": "4"})
	_assert_result_is_malformed({"ok": true, "seq": 9007199254740992.0})


func test_a_rejection_with_a_bad_reason_or_problems_closes_the_socket_and_gives_down_once() -> void:
	_assert_result_is_malformed({"ok": false, "problems": []})
	_assert_result_is_malformed({"ok": false, "reason": "other", "problems": []})
	_assert_result_is_malformed({"ok": false, "reason": 4, "problems": []})
	_assert_result_is_malformed({"ok": false, "reason": "invalid"})
	_assert_result_is_malformed({"ok": false, "reason": "invalid", "problems": "x"})
	_assert_result_is_malformed({"ok": false, "reason": "invalid", "problems": {}})


func test_a_correct_accepted_result_is_given_to_the_submission() -> void:
	_assert_result_is_accepted({"ok": true, "seq": 4})
	_assert_result_is_accepted({"ok": true, "seq": 9007199254740991})


func test_a_correct_rejection_is_given_to_the_submission_for_each_reason() -> void:
	for reason in ["not-permitted", "not-running", "unknown-type", "invalid"]:
		_assert_result_is_accepted({"ok": false, "reason": reason, "problems": []})


func test_a_result_for_an_unknown_request_changes_nothing() -> void:
	var h := Fake.Harness.new()
	h.link()
	h.receive({"t": "result", "request": 99, "result": {"ok": true, "seq": 1}})
	assert_equal(h.sockets[0].close_count, 0)
	assert_equal(h.down_count, 0)


func test_down_comes_once_at_the_start_when_the_socket_does_not_open() -> void:
	var h := Fake.Harness.new()
	h.connect_result = ERR_CANT_CONNECT
	h.client.poll(0)
	assert_equal(h.down_count, 1)
	h.client.poll(500)
	h.client.poll(1500)
	assert_equal(h.down_count, 1)
	assert_equal(h.sockets.size(), 3)


func test_down_comes_when_the_socket_closes_before_it_opens() -> void:
	var h := Fake.Harness.new()
	h.client.poll(0)
	h.last_socket().drop()
	h.client.poll(1)
	assert_equal(h.down_count, 1)


func test_down_comes_once_for_each_loss_and_again_after_a_welcome() -> void:
	var h := Fake.Harness.new()
	h.link()
	assert_equal(h.down_count, 0)
	h.last_socket().drop()
	h.step(1)
	assert_equal(h.down_count, 1)
	h.step(500)
	h.last_socket().drop()
	h.step(1)
	assert_equal(h.down_count, 1)
	h.step(1000)
	h.connect_socket()
	h.welcome()
	h.last_socket().drop()
	h.step(1)
	assert_equal(h.down_count, 2)


func test_refused_comes_once_for_each_period_with_no_link() -> void:
	var h := Fake.Harness.new()
	h.connect_socket()
	h.receive({"t": "refused", "reason": "id-in-use", "message": "A subsystem ID is in use."})
	assert_equal(h.refused_events, [{"reason": "id-in-use", "message": "A subsystem ID is in use."}])
	assert_equal(h.down_count, 1)
	assert_equal(h.sockets[0].close_count, 1)
	h.step(500)
	h.connect_socket()
	h.receive({"t": "refused", "reason": "stopped", "message": "stopped"})
	assert_equal(h.refused_events.size(), 1)
	h.step(1000)
	h.connect_socket()
	h.welcome()
	h.last_socket().drop()
	h.step(1)
	h.step(500)
	h.connect_socket()
	h.receive({"t": "refused", "reason": "stopped", "message": "stopped"})
	assert_equal(h.refused_events.size(), 2)


func test_the_waits_are_500_1000_2000_4000_then_5000() -> void:
	var h := Fake.Harness.new()
	h.connect_result = ERR_CANT_CONNECT
	var attempts: Array[int] = []
	var seen := 0
	for ms in range(0, 20000):
		h.poll_at(ms)
		if h.sockets.size() > seen:
			seen = h.sockets.size()
			attempts.append(ms)
	assert_equal(attempts, [0, 500, 1500, 3500, 7500, 12500, 17500])


func test_the_wait_is_500_again_after_a_welcome() -> void:
	var h := Fake.Harness.new()
	h.connect_result = ERR_CANT_CONNECT
	h.poll_at(0)
	h.poll_at(500)
	h.poll_at(1500)
	h.connect_result = OK
	h.poll_at(3500)
	h.last_socket().open()
	h.poll_at(3500)
	h.welcome()
	h.last_socket().drop()
	h.poll_at(4000)
	assert_equal(h.sockets.size(), 4)
	h.poll_at(4499)
	assert_equal(h.sockets.size(), 4)
	h.poll_at(4500)
	assert_equal(h.sockets.size(), 5)


func _ids_of(socket: RefCounted) -> Array:
	var ids: Array = []
	for subsystem: Dictionary in Fake.Harness.new().hello_of(socket)["subsystems"]:
		ids.append(subsystem["id"])
	return ids


func test_a_new_link_has_the_same_ids() -> void:
	var h := Fake.Harness.new()
	h.link()
	var first := _ids_of(h.sockets[0])
	h.last_socket().drop()
	h.step(1)
	h.step(500)
	h.connect_socket()
	h.welcome()
	h.last_socket().drop()
	h.step(1)
	h.step(500)
	h.connect_socket()
	assert_equal(_ids_of(h.last_socket()), first)
	assert_true(_matches(ID_CONTROLS, first[1]), "form")


func test_new_ids_come_after_id_in_use_and_stay_for_the_next_links() -> void:
	var h := Fake.Harness.new()
	h.connect_socket()
	var first := _ids_of(h.last_socket())
	h.receive({"t": "refused", "reason": "id-in-use", "message": "A subsystem ID is in use."})
	h.step(500)
	h.connect_socket()
	var second := _ids_of(h.last_socket())
	assert_true(first[0] != second[0], "first id")
	assert_true(first[1] != second[1], "second id")
	assert_true(_matches(ID_CONTROLS, second[1]), "form")
	h.welcome()
	h.last_socket().drop()
	h.step(1)
	h.step(500)
	h.connect_socket()
	assert_equal(_ids_of(h.last_socket()), second)


func test_the_same_ids_stay_after_a_refusal_with_a_different_reason() -> void:
	var h := Fake.Harness.new()
	h.connect_socket()
	var first := _ids_of(h.last_socket())
	h.receive({"t": "refused", "reason": "stopped", "message": "stopped"})
	h.step(500)
	h.connect_socket()
	assert_equal(_ids_of(h.last_socket()), first)


func test_the_hub_side_stops_and_starts() -> void:
	var h := Fake.Harness.new()
	var first := h.link()
	h.receive({"t": "event", "event": "stopping"})
	h.last_socket().drop()
	h.step(1)
	assert_equal(h.down_count, 1)
	h.step(500)
	h.connect_socket()
	h.welcome({"state": {"counter": {"count": 0}}})
	assert_equal(h.linked_events.size(), 2)
	assert_equal(h.linked_events[1][0].read(), {"counter": {"count": 0.0}})
	assert_equal(first[0].read()["counter"], {"count": 6.0})
	assert_equal(h.down_count, 1)


func test_close_twice_does_nothing_the_second_time() -> void:
	var h := Fake.Harness.new()
	h.link()
	h.client.close()
	h.client.close()
	assert_equal(h.sockets[0].close_count, 1)


func test_close_during_a_wait_stops_the_attempts() -> void:
	var h := Fake.Harness.new()
	h.connect_result = ERR_CANT_CONNECT
	h.poll_at(0)
	h.client.close()
	h.poll_at(100000)
	assert_equal(h.sockets.size(), 1)
	assert_equal(h.down_count, 1)
	assert_equal(h.linked_events.size(), 0)


func test_close_while_the_socket_connects_gives_no_link_and_no_down() -> void:
	var h := Fake.Harness.new()
	h.client.poll(0)
	h.client.close()
	h.last_socket().open()
	h.poll_at(10)
	h.poll_at(100000)
	assert_equal(h.sockets.size(), 1)
	assert_equal(h.last_socket().sent.size(), 0)
	assert_equal(h.last_socket().close_count, 1)
	assert_equal(h.linked_events.size(), 0)
	assert_equal(h.down_count, 0)


func test_close_inside_a_linked_handler_stops_everything() -> void:
	var h := Fake.Harness.new()
	_closer = h.client
	h.client.linked.connect(_close_client)
	h.link()
	h.last_socket().drop()
	h.poll_at(100000)
	assert_equal(h.sockets.size(), 1)
	assert_equal(h.linked_events.size(), 1)
	assert_equal(h.down_count, 0)
	assert_equal(h.sockets[0].close_count, 1)


func test_a_list_with_no_subsystem_gives_an_error_and_no_socket() -> void:
	var h := Fake.Harness.new([])
	assert_true(h.client.error != "", "error")
	h.poll_at(0)
	h.poll_at(100000)
	assert_equal(h.sockets.size(), 0)
	assert_equal(h.down_count, 0)


func test_seq_gives_the_number_of_the_last_input() -> void:
	var h := Fake.Harness.new()
	assert_equal(h.client.seq(), 0, "before the link")
	h.link({"seq": 3})
	assert_equal(h.client.seq(), 3, "after welcome")
	h.receive(_applied(4))
	assert_equal(h.client.seq(), 4, "after applied")


func _bytes_urls(url: String) -> Array:
	var h := Fake.Harness.new(Fake.Harness.DEFAULT_SUBSYSTEMS, {"url": url})
	var urls: Array = []
	for port: RefCounted in h.link():
		urls.append(port.bytes_url("sha256-ab"))
	return urls


func test_bytes_url_of_a_link_at_link() -> void:
	assert_equal(_bytes_urls("ws://127.0.0.1:4749/link"), ["http://127.0.0.1:4749/bytes/sha256-ab", "http://127.0.0.1:4749/bytes/sha256-ab"])


func test_bytes_url_of_wss_in_capitals_with_no_path() -> void:
	assert_equal(_bytes_urls("WSS://example.com")[0], "https://example.com/bytes/sha256-ab")


func test_bytes_url_keeps_the_path_and_drops_the_query_and_the_fragment() -> void:
	assert_equal(_bytes_urls("ws://h:1/constructs/pl%20ay/link?x=/a#b")[1], "http://h:1/constructs/pl%20ay/bytes/sha256-ab")


func test_bytes_url_is_empty_for_an_http_address() -> void:
	assert_equal(_bytes_urls("http://h/link"), ["", ""])


func test_bytes_url_is_empty_with_no_address() -> void:
	var h := Fake.Harness.new(Fake.Harness.DEFAULT_SUBSYSTEMS, {"url": ""})
	assert_true(h.client.error != "", "error")
	var script = load("res://wishem/remote_port.gd")
	var port = script.new(script.LinkState.new({}), "id", "output", Callable(), Callable())
	assert_equal(port.bytes_url("sha256-ab"), "")


func test_a_patch_changes_the_part_and_keeps_each_other_part() -> void:
	var h := Fake.Harness.new()
	var ports := h.link({"state": {"store": {"a": 1}, "time": {"ms": 0}}})
	var before: Dictionary = ports[0].read()
	h.receive(_applied(4, {}, {"time": {"s": {"ms": 500}}}))
	var after: Dictionary = ports[0].read()
	assert_equal(after["time"], {"ms": 500.0})
	assert_true(is_same(after["store"], before["store"]), "store")
	assert_true(not is_same(after["time"], before["time"]), "time")
	assert_equal(h.client.seq(), 4)
	assert_equal(h.down_count, 0)


func test_a_reader_keeps_the_state_that_it_got() -> void:
	var h := Fake.Harness.new()
	var ports := h.link({"state": {"store": {"entities": [{"fields": {"x": 1}}]}}})
	var held: Dictionary = ports[0].read()["store"]
	var text := _text(held)
	var fields := {"p": {"fields": {"s": {"x": 5}}}}
	h.receive(_applied(4, {}, {"store": {"p": {"entities": {"p": {"0": fields}}}}}))
	assert_equal(_text(held), text)
	assert_equal(ports[0].read()["store"], {"entities": [{"fields": {"x": 5.0}}]})


func test_a_rewind_with_a_part_and_a_patch_gives_one_event() -> void:
	var h := Fake.Harness.new()
	var ports := h.link({"state": {"counter": {"count": 6}, "time": {"ms": 900}}})
	var events: Array = []
	ports[0].subscribe(events.append)
	h.receive(_applied(4, {"time": {"ms": 0}}, {"counter": {"s": {"count": 4}}}, "hub/rewind"))
	assert_equal(ports[0].read(), {"counter": {"count": 4.0}, "time": {"ms": 0.0}})
	assert_equal(events.size(), 1)
	assert_equal(events[0]["input"]["type"], "hub/rewind")


func test_each_patch_example_through_the_link() -> void:
	for item: Dictionary in _patch_fixture("patchExamples"):
		var h := Fake.Harness.new()
		var ports := h.link({"state": {"part": item["before"]}})
		h.receive(_applied(4, {}, {"part": item["patch"]}))
		assert_equal(h.down_count, 0, item["name"])
		assert_equal(_text(ports[0].read()["part"]), _text(item["after"]), item["name"])


func test_a_length_with_a_decimal_point_in_the_message() -> void:
	var h := Fake.Harness.new()
	var ports := h.link({"state": {"part": {"log": ["a", "b"]}}})
	var patch := '{"p":{"log":{"n":3.0,"s":{"2":"c"}}}}'
	h.receive('{"t":"applied","input":{"seq":4},"parts":{},"patches":{"part":%s}}' % patch)
	assert_equal(ports[0].read()["part"], {"log": ["a", "b", "c"]})


func test_each_malformed_patch_example_ends_the_link() -> void:
	for item: Dictionary in _patch_fixture("malformedPatches"):
		var message := _applied(4, {}, {"part": item["patch"]})
		_assert_message_ends_the_link({"part": item["before"]}, message, item["name"])


func test_an_applied_with_no_patches_ends_the_link() -> void:
	var message := _applied(4, {"counter": {"count": 8}})
	message.erase("patches")
	_assert_message_ends_the_link({"counter": {"count": 6}}, message, "no patches")


func test_an_applied_with_no_object_parts_or_patches_ends_the_link() -> void:
	for key: String in ["parts", "patches"]:
		for value: Variant in [null, [], 1, "x"]:
			var message := _applied(4)
			message[key] = value
			_assert_message_ends_the_link({"counter": {"count": 6}}, message, "%s %s" % [key, str(value)])
	var without := _applied(4)
	without.erase("parts")
	_assert_message_ends_the_link({"counter": {"count": 6}}, without, "no parts")


func test_one_id_in_parts_and_patches_ends_the_link() -> void:
	var message := _applied(4, {"counter": {"count": 8}}, {"counter": {"s": {"count": 9}}})
	_assert_message_ends_the_link({"counter": {"count": 6}}, message, "both")


func test_a_patch_for_a_part_that_the_client_does_not_have_ends_the_link() -> void:
	var message := _applied(4, {}, {"other": {"s": {"count": 9}}})
	_assert_message_ends_the_link({"counter": {"count": 6}}, message, "unknown part")


func test_one_bad_patch_keeps_each_part_of_the_message() -> void:
	var patches := {"counter": {"s": {"count": 9}}, "list": {"x": 1}}
	var message := _applied(4, {"time": {"ms": 500}}, patches)
	_assert_message_ends_the_link({"counter": {"count": 6}, "list": [1], "time": {"ms": 0}}, message, "one bad patch")


func test_a_new_link_after_a_bad_patch_gets_the_full_state() -> void:
	var h := Fake.Harness.new()
	h.link({"state": {"counter": {"count": 6}}})
	h.receive(_applied(4, {}, {"counter": {"x": 1}}))
	h.step(500)
	assert_equal(h.sockets.size(), 2)
	h.connect_socket()
	h.welcome({"seq": 9, "state": {"counter": {"count": 40}}})
	assert_equal(h.linked_events.size(), 2)
	assert_equal(h.linked_events[1][0].read(), {"counter": {"count": 40.0}})
	h.receive(_applied(10, {}, {"counter": {"s": {"count": 41}}}))
	assert_equal(h.linked_events[1][0].read(), {"counter": {"count": 41.0}})
	assert_equal(h.down_count, 1)
