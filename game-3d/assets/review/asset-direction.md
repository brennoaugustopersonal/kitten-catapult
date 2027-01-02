# Toy garden asset direction

| Piece | Gameplay read | Kitten Catapult identity | Small silhouette | Palette | Surface | Reject |
| --- | --- | --- | --- | --- | --- | --- |
| Ginger | Balanced Super Meow | Orange tabby with bell and powerful cheeks | Broad grin, banded tail | Apricot, cream, teal | Soft plush | Ordinary orange sphere |
| Snowy | Fast Turbo | Streamlined white kitten with trailing scarf | Slim body, scarf flick | Snow, ice blue, cyan accent | Plush and felt | Recolored Ginger |
| Shadow | Heavy Yarn Explosion | Pillow-shaped explosive kitten | Broad shoulders and fluffy tail | Charcoal, indigo, warm yellow eyes | Soft plush | Realistic black cat |
| Scout | Skittish enemy | Little thief with a twitchy nose | Jumbo ears and curved tail | Warm gray and rose | Soft-touch toy | Anonymous rodent |
| Guard | Tough enemy | Mouse hiding under a toy helmet | Wide torso and bowl-shaped helmet | Cool gray and muted steel | Plush and satin metal | Human knight in miniature |
| King | Boss | Pompous leader of the yarn thieves | Gold crown and flared cape | Plum gray, purple, muted gold | Plush and satin metal | Generic fantasy king |
| Slingshot | Aim and fire | The soft wooden launcher visibly bends under pull | Fork, elastic V, sturdy foot | Honey wood, muted teal and leather | Beveled toy wood | Real-world weapon realism |
| Chroma Yarn | Collect to charge | Floating loops expose the wound power yarn | Round coil with detached arcs | Reserved electric magenta/cyan/yellow | Felt with emissive threads | Plain glowing sphere |
| Round tree | Soft garden backdrop | Round toy-garden canopy | Lopsided rounded cluster | Sage and walnut | Matte toy wood | Forest realism |
| Pine | Landmark variety | Stack of toy-garden canopy tiers | Tiered wedge | Muted green and walnut | Matte toy wood | Generic conifer texture |
| Fence | Garden boundary | Soft wooden rails frame launches | Paired rails and tall posts | Lavender brown and tan | Beveled wood | Razor-thin planks |
| Bush | Low cover | Lumpy garden cushion | Low three-lobed shape | Sage and mint | Matte soft-touch toy | High contrast visual noise |
| Rock | Ground landmark | Rounded pebble-like garden toy | Two faceted lobes | Cool muted gray | Soft stone | Jagged fantasy boulder |
| Flower | Small garden accent | Single stitched-looking toy blossom | Five petals on a short stem | Dusty rose, seed gold, sage | Felt | Chroma-coded collectible |

Rig poses are in-place at 30 fps; the game moves the overall asset. The launcher uses
local bone motion for its arms, elastic and pouch. All props share a centered ground
pivot and overlap in their pack by design: instantiate them by mesh name, not as a
single scene. Full gameplay-camera review follows integration.

Cartoon pass: Ginger reads by his flame-shaped tuft and curved tabby bands;
Snowy by swept ears and a two-joint aviator scarf; Shadow by a broad, low
silhouette, gold eyes and a tufted tail. Match them to the existing powers
without borrowing the collectible's rainbow. Cast the mice as startled
toy thieves: Scout's big ears, Guard's oversized riveted bowl and King's
crown, swept mustache and ermine hem must read as distinct shapes. Carve
a paw into the launcher's raised wooden plinth and wrap the forks like
spools of yarn. Reject flat silhouettes, tiny realistic detailing and
uniform stiffness; keep faces, poses and the fork easy to read at game scale.

From `game-3d/`, rebuild and check the assets with:

```sh
/home/ubuntu/bin/blender --background --factory-startup --python-exit-code 1 --python assets/blender/build_all.py
python3 assets/review/validate_glb.py
node assets/review/verify_babylon.mjs
```

Blender forward is −Y; the exported kitten muzzles point toward +Z when loaded
into Babylon's default left-handed scene.
