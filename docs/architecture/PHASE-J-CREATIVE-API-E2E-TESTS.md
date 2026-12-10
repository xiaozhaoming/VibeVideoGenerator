# Phase J — V3 creative API end-to-end coverage (0.18.0)

- Corrected the approved-direction validation path: the Directions endpoint requires at least two proposals, while the Storyboard endpoint accepts exactly one confirmed proposal.
- Added an HTTP-level integration test with an injected fake model client. It executes Brief → Directions → single-direction approval → Storyboard → repository persistence → project listing through real Express routes.
- The test asserts AI-research facts remain marked `unverified`, generated directions preserve separate VisualSpec and AudioSpec IDs, arbitrary storyboard shot count remains intact, and executable capabilities resolve into a ready plan only when both registered adapters match.
- The test uses a temporary local project directory and removes it after completion.

This is API integration coverage. It does not make external research sources independently verified, and does not exercise an actual Hermes Agent runtime; the real local LLM provider remains the existing Hermes-compatible provider gateway.
