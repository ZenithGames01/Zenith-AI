import { Router } from "express";
import { HttpError } from "../middleware/errorHandler.js";
import { publicModel, type ModelRegistry } from "../services/modelRegistry.js";
import { modelId } from "../services/modelSchema.js";

export function modelsRouter(registry: ModelRegistry) {
  const router = Router();
  router.get("/", (req, res) => {
    const tier = req.session?.user.tier ?? "free";
    res.json({ models: registry.listForTier(tier), catalog: registry.catalogForTier(tier) });
  });
  router.get("/:id", (req, res) => {
    const id = modelId.safeParse(req.params.id);
    const model = id.success ? registry.getForTier(id.data, req.session?.user.tier ?? "free") : undefined;
    if (!model) throw new HttpError(404, "MODEL_NOT_FOUND", "This model isn't available for your account.");
    res.json({ model: publicModel(model) });
  });
  return router;
}
