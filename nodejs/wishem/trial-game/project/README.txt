This is a Wishem project: the fixture game of the asset designer trial.

The game is a fixed shooter on one screen. The arrow keys move the player. Space fires.
Each piece of art is a placeholder: a filled rectangle of one color.
A shield block takes three hits and shows shield-block, shield-block-2, and shield-block-3 in turn.
The enemies of the top row show enemy-a and enemy-a-2 in turn, one for each step of the formation.

Start the workbench:
  wishem workbench

Then press Run in the region Run, and select the stage to give it the keys.

Run the kept play-tests of the product:
  wishem test

The art:
  asset-slots.json lists each art slot: its name, its size in pixels, and a description.
  The image of a slot is product/model/assets/<name>.png.
  To change the art of a slot, save a new PNG file of the same size over that file.
  Change no script, no view, and no model file.
