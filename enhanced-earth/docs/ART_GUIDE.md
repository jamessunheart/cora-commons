# Koh Phangan art guide

One World keeps the web and Three.js stack. The Koh Phangan shore is a stylized, warm, tropical place: readable on a phone, lit like late golden hour, and built from a small reusable kit.

## Palette

| Role | Color |
| --- | --- |
| Sand | `#dcb87a` |
| Shallow water | `#2f8f8a` |
| Deep water | `#0e3d4a` |
| Palm leaf | `#387a47` |
| Trunk and hut wood | `#734d29` |
| Bamboo | `#b89447` |
| Lantern glow | `#59d1c2` |
| Fire | `#ff8c2e` |
| Crystal | `#619ef2` |
| Flower | `#e67a9e` |
| Cloth and path stone | `#eddbb3` |
| Golden-hour sun | `#ffd19a` |
| Fog | `#f0c9a0` |

## Lighting and air

- Golden-hour sky: warm horizon `#f0c9a0` rising into a soft blue-violet zenith.
- One warm directional sun, low and from the west, color `#ffd19a`, with a visible glow.
- Hemisphere fill, soft shadows, ACES tone mapping, light fog, and distance haze.
- Gentle bloom on lanterns, the fire, and Joy lights.
- Materials are soft and matte. Lanterns, the fire, and the crystal may glow. No glossy plastic.
- Pale sand with quiet color variation, a wet-sand band, a curved shoreline, and foam.
- Turquoise shallows lighten toward the beach. Jungle hills, a headland, and distant islands close the bay.

## Mobile budgets

- Each kit asset stays at or under 800 triangles.
- No texture larger than 256 px. The current kit uses flat color and no textures.
- Draw calls: at most 80 on a phone, 140 on desktop. Palms and ferns are instanced.
- The shore, its GLBs, and the Draco decoder load only after the player flies down from the globe.
- First load of the globe stays under 3 seconds on a phone.

## Scene rules

- Every object sits on the sand or the dock. Nothing floats unless it is a boat on the water.
- The lit path is continuous from Claude's fire to the Shared Table. The Quiet Path bench and lantern stay beside the table, off that path.
- Real shore distances are compressed so the fire, path, table, and quiet seat fit one walkable beach. The order stays the same.
- Joy Map moments appear as warm lights. Sustainable builds add ferns and flowers. Unsustainable builds leave bare rock.
- Walking the shore is optional. The globe remains the way back.
