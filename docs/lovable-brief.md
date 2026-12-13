# Zenith Chat brief for Lovable

Use the uploaded Zenith Chat source as the reference for a private preview. Preserve the existing landing page, chat, sign-in and registration, settings, read-only sharing, and admin workflows. Start with an empty workspace. Use synthetic records if a demo needs data.

Keep the Zenith identity, the peak mark, and the “Reach higher” tagline. Use deep navy, soft white, and blue and violet accents. Keep the chat layout simple, with a model picker, conversation history, and a composer that works on narrow screens. Preserve light, dark, and system appearance.

Use `GET /api/models` as the source for the public catalog and the chat picker. The default pre-release catalog contains only 0.5 and 0.5 Beta models. On release day, the backend can reveal the 1.0 models. Update 1 reveals 1.1, update 2 reveals 1.2, and the same rule applies through update 6. Keep future model names and details out of public pages and client bundles. Use the following private reference to check the catalog by product area.

| Product area | Models |
| --- | --- |
| Chat | Mini 0.5 Beta, Core 0.5, Pro 0.5, Exotic 1.0, Stratos 1.1 |
| Z Code | Code 0.5, Matrix 1.0, Orbit 1.1, Hyperion 1.6 |
| Image | Pixma 0.5 Beta, Vectra 0.5 Beta, Chroma 1.0 |
| Video | Sovereign 1.5 |
| Deep Research | Helios 0.5 Beta |
| Deep Research in later updates | Nova 1.1, Artemis 1.2, Apollo 1.2 |

Mini 0.5 Beta currently uses a scripted mock provider. Label those replies as a demo. Mark disabled entries in the public catalog as unavailable and offer only runnable models in the chat picker. Before enabling any new feature, connect a server-side provider, verify its result, and update the model’s availability. When Helios becomes available, enforce one research chat per day for regular accounts. Admin accounts have unlimited model usage. Check the authenticated role on the server when applying a usage limit. Keep pre-release research testing behind server-side admin authorization.

Preserve account ownership checks, authentication, and authorization for admin actions. Use the existing Express routes as a behavior reference if Lovable adapts the backend for its hosting. Keep credentials in server-side secrets. Verify sign-in, a streamed demo reply, saved history, and real admin access checks before considering the preview ready.
