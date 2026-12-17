# OrbUI free components

20 animated React components for AI interfaces: chat, agent steps, streaming text, thinking states and voice orbs. They are the free part of [OrbUI](https://orbui.dev), where you can see each one moving.

Built with React, Tailwind CSS v4 and [Motion](https://motion.dev). MIT licensed.

## Components

**Text**

- [Streaming Text](https://orbui.dev/components/streaming-text): Tokens fade in from a soft blur as an LLM response streams in.
- [Text Shimmer](https://orbui.dev/components/text-shimmer): A highlight sweeps across a label to show work in progress.
- [Typing Indicator](https://orbui.dev/components/typing-indicator): Three dots bouncing in a staggered wave.
- [Citation](https://orbui.dev/components/citation): An inline source chip that opens a preview card on hover or focus.
- [Code Block](https://orbui.dev/components/code-block): An AI-response code block that streams in line by line and folds long snippets.

**Reasoning**

- [Thinking](https://orbui.dev/components/thinking): A live reasoning trace: the current step, a running timer, then it folds into “Thought for Ns”.
- [Response Skeleton](https://orbui.dev/components/response-skeleton): Placeholder lines that cascade in and shimmer while a reply loads.

**Agents**

- [Tool Call](https://orbui.dev/components/tool-call): Shows an agent's function call moving from queued to running to done or failed.
- [Agent Steps](https://orbui.dev/components/agent-steps): A plan checklist where the connecting line fills as an agent completes each step.

**Input**

- [Prompt Input](https://orbui.dev/components/prompt-input): An auto-growing chat input whose send button turns into a stop button.
- [Suggestion Chips](https://orbui.dev/components/suggestion-chips): Starter prompts that cascade in and lift on hover.
- [Attachment Chip](https://orbui.dev/components/attachment-chip): A file chip with an upload ring that resolves into a check.

**Orbs**

- [Voice Orb](https://orbui.dev/components/voice-orb): An animated gradient orb for voice agents that reacts to state and audio level.
- [Halo Rings](https://orbui.dev/components/orb-halo): Thin rings of light ripple out from a dark core like sound waves, and drift inward while it listens.

**Chat**

- [Chat Message](https://orbui.dev/components/chat-message): User and assistant messages that arrive from their own side, with the reply streaming in word by word.

**Feedback**

- [Message Actions](https://orbui.dev/components/message-actions): Copy, regenerate and feedback buttons with small rewards.
- [Animated Number](https://orbui.dev/components/animated-number): Digits roll into place like an odometer when the value changes.
- [Context Meter](https://orbui.dev/components/context-meter): A ring showing how much of the model's context window is used.

**Image Generation**

- [Ink Bloom](https://orbui.dev/components/image-bloom): The image spreads outward from a few seed points, like ink blooming in water.

**Agent States**

- [Status Pill](https://orbui.dev/components/status-pill): Pairs any agent-state loader with a shimmering label and rolling dots.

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

OrbUI has 180 components. The other 160 come with [OrbUI Pro](https://orbui.dev/pricing) and are not in this repository.

## License

The code in this repository is MIT licensed. See [LICENSE](LICENSE). OrbUI Pro components are covered by the [OrbUI terms](https://orbui.dev/terms).
