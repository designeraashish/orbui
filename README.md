# OrbUI free components

26 animated React components for AI interfaces: orbs, agent faces, agent states, AI backgrounds and answer cards, plus the small parts they import. They are the free part of [OrbUI](https://orbui.dev), where you can see each one moving.

Built with React, Tailwind CSS v4 and [Motion](https://motion.dev). MIT licensed.

## Components

**Orbs**

- [Voice Orb](https://orbui.dev/components/voice-orb): An animated gradient orb for voice agents that reacts to state and audio level.
- [Bubble Orb](https://orbui.dev/components/orb-bubble): A soap bubble whose film swirls through the palette, racing to listen, turning to think and rippling with the voice.
- [Nebula Orb](https://orbui.dev/components/orb-nebula): A dark sphere with bright filaments curling inside it that wind tighter while it thinks and thicken with the voice.
- [Coil Orb](https://orbui.dev/components/orb-coil): A spiral of dots tilted in space, beads at its edge and specks at its heart, streaming out with the voice and in to listen, winding tighter to think.
- [Dither Orb](https://orbui.dev/components/orb-dither): A lit sphere printed in four colours with an ordered dither, whose lamp comes forward to listen and whose clouds bank into spirals to think.

**Agent States**

- [Agent State Orb](https://orbui.dev/components/agent-state-orb): One dotted indicator for every agent action: its dots morph into a new formation when the action changes.
- [Status Pill](https://orbui.dev/components/status-pill): Pairs any agent-state loader with a shimmering label and rolling dots.
- [Thinking Sphere](https://orbui.dev/components/thinking-sphere): A slowly turning sphere of dots with a band of light rolling across it.
- [Thought Morph](https://orbui.dev/components/thought-morph): One cloud of dots that flows between agent states: sphere, radar, helix, route and page.
- [Building Cube](https://orbui.dev/components/building-cube): A dotted cube that assembles layer by layer while it turns, then rebuilds.

**AI Backgrounds**

- [Attention Background](https://orbui.dev/components/attention-background): A field of cells that lights up where attention falls. Send a prompt and the activity spreads out from your prompt box.
- [Diffusion Background](https://orbui.dev/components/diffusion-background): A pixel landscape that breaks into coarse noise while your AI thinks and settles into a picture as it creates.
- [Context Background](https://orbui.dev/components/context-background): Dotted paths carry information up into your prompt box while it thinks, and the answer back out when it speaks.
- [Arrow Field Background](https://orbui.dev/components/arrow-field-background): Streams of small pixel arrows climb either side of your headline over a deep blue glow.
- [Liquid Glass Background](https://orbui.dev/components/liquid-glass-background): Liquid chrome behind a row of thick glass tiles, with its light spilling up behind your headline.

**Agent Faces**

- [Dot Agent](https://orbui.dev/components/dot-agent): Thousands of WebGL dots that become a different shape for everything your agent does, and then the picture it makes.
- [Face Slices](https://orbui.dev/components/face-slices): A soft character cut into pastel slices that twist to think, slide one out to scan and fan apart to create.
- [Two Eyes](https://orbui.dev/components/two-eyes): A black lacquer pebble with glowing eyes and a colour rim light that change with what it is doing.
- [Fur Ball](https://orbui.dev/components/fur-ball): A ball of 26,000 soft hairs that stands up to listen, swirls to think and takes on the colours of your picture.
- [Jellyfish](https://orbui.dev/components/jellyfish): A jellyfish drawn in fine lines that drifts when idle, opens to listen and pulses with every word.

**Answer Cards**

- [Answer Card](https://orbui.dev/components/answer-card): The parts every answer card is made of: a surface that folds to one line, bars that turn into values, and the small controls. Make your own with it.
- [Question Card](https://orbui.dev/components/question-card): Your agent asks one thing and the person answers with one press, a number key, or their own words.
- [Compare Card](https://orbui.dev/components/compare-card): Options side by side with the agent’s pick lit. Say what matters most and the light moves to the option that wins it.
- [Booking Card](https://orbui.dev/components/booking-card): Your days with the meetings already on them. Slide the block along and it only stops where you’re free.
- [Email Card](https://orbui.dev/components/email-card): An email your agent wrote. Type straight into it or have it rewritten, and take it back for a few seconds after sending.
- [Plan Card](https://orbui.dev/components/plan-card): A day your agent planned, yours to adjust. Swap a stop for its other idea or drop it, and every time after it moves.

## Set up

You need React 18 or later and Tailwind CSS v4.

1. Install the packages:

   ```bash
   npm install motion clsx tailwind-merge
   ```

2. Copy `styles/` into your project and import `styles/globals.css` from your app's main CSS file (or use it as that file). It adds the design tokens and maps them to Tailwind classes such as `bg-card` and `text-fg-muted`. It replaces Tailwind's default colours.
3. Copy `lib/` and the components you want from `components/orbui/`. The files import each other as `@/lib/…` and `@/components/orbui/…`, so set the `@/` path alias, or change the imports.
4. Light theme is the default. Add `data-theme="dark"` to `<html>` for dark.

The [Get started](https://orbui.dev/get-started) page explains each file, and every component page on orbui.dev has its props and a "Copy prompt" button for Claude Code, Cursor and other coding agents.

## Use

```tsx
import { VoiceOrb } from "@/components/orbui/voice-orb";

<VoiceOrb state="speaking" level={audioLevel} />
```

## More components

OrbUI has 308 components. The other 282 come with [OrbUI Pro](https://orbui.dev/pricing) and are not in this repository.

## License

The code in this repository is MIT licensed. See [LICENSE](LICENSE). OrbUI Pro components are covered by the [OrbUI terms](https://orbui.dev/terms).
