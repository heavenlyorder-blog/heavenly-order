import { Router, type IRouter } from "express";
import healthRouter from "./health";
import surahsRouter from "./surahs";
import authRouter from "./auth";
import bookmarksRouter from "./bookmarks";
import searchRouter from "./search";
import shareImagesRouter from "./share-images";

const router: IRouter = Router();

router.use(healthRouter);
router.use(surahsRouter);
router.use(authRouter);
router.use(bookmarksRouter);
router.use(searchRouter);
router.use(shareImagesRouter);

export default router;
