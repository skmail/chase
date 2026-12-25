# Objects from the world library

The MCP server `world` is a library of procedural 3D objects in metres. Look there before you model an object. It has many presets and
settings for each object, and many styles, so it does not decide the art direction: this project does (`docs/plan.md`).

**Get an object**

1. Search with `find_objects`. Then call `get_object` without `code` to see its picture, presets and settings.
2. Call `get_object` with `into` (complete path of the source folder of this project) and `code`: the target that fits the renderer of this
   project. The tool lists its targets. Follow the instructions in the answer, and never edit the files that it writes.
3. Set the style of this project in one place, for all objects. Change an object with `preset`, `settings` and `seed`.
4. Many of the same object are instances. Build objects during the load or in the background, never in a frame.

**If nothing fits**

1. Call `request_object` for a family ("water well"), not for one variant. One at a time. A build uses the user's Claude plan.
2. Put a grey box of the right size in its place. Give it the name of the object.
3. Run the command from the answer as a background task, and go on. Do not wait and do not ask again and again.
4. When the command says that the object is ready, replace the box. If it says `not ready`, keep the box and tell the user.

At the start of a session, look for boxes that are left and call `request_object` again with the same names.

**When the library is the wrong tool**

Tell the user, and do not force it: the renderer is not one of its targets, the game is 2D, no style is near the art direction, or the
object is a hero piece that the user wants to design.
