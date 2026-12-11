# Zenith Chat brief for Lovable

Use the uploaded Zenith Chat source as the reference for a private preview. Preserve the existing landing page, chat, sign-in and registration, settings, read-only sharing, and admin workflows. Start with an empty workspace. Use synthetic records if a demo needs data.

Keep the Zenith identity, the peak mark, and the “Reach higher” tagline. Use deep navy, soft white, and blue and violet accents. Keep the chat layout simple, with a model picker, conversation history, and a composer that works on narrow screens. Preserve light, dark, and system appearance.

Use the model definitions in `config/models.config.ts` as the source of truth. Show the following lineup by product area. Keep planned entries separate from models that can accept requests.

| Product area | Models |
| --- | --- |
| Chat | Mini 0.5 Beta, Core 0.5, Pro 0.5, Exotic 1.0, Stratos 1.1 |
| Z Code | Code 0.5, Matrix 1.0, Orbit 1.1, Hyperion 1.6 |
| Image | Pixma 0.5 Beta, Vectra 0.5 Beta, Chroma 1.0 |
| Video | Sovereign 1.5 |
| Deep Research | Helios 0.5 Beta |
| Admin-only research | Nova 1.1, Artemis 1.2, Apollo 1.2 |

Mini 0.5 Beta currently uses a scripted mock provider. Label those replies as a demo. Treat the remaining entries as prompts for future integrations. Before enabling any new feature, connect a server-side provider, verify its result, and update the model’s availability. When Helios becomes available, enforce one research chat per account per day on the server. Keep the unreleased research entries behind server-side admin authorization. The product areas above define the scope of this preview.

Preserve account ownership checks, authentication, and authorization for admin actions. Use the existing Express routes as a behavior reference if Lovable adapts the backend for its hosting. Keep credentials in server-side secrets. Verify sign-in, a streamed demo reply, saved history, and real admin access checks before considering the preview ready.
