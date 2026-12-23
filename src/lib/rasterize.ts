import * as Effect from "effect/Effect";
import { ChartExportError, exportOperation } from "./chart-export";

const PADDING_PX = 32;
const PIXEL_RATIO = 2;

/** A laid-out piece of the image, placed relative to the header's top left. */
export type Box = { x: number; y: number; width: number; height: number };
type SvgLayer = Box & { svg: string };
/** HTML text, such as the title and the legend's labels. */
export type TextRun = Box & { text: string; font: string; color: string };
export type Rendered = {
	/** The measured height of the header and chart together. */
	height: number;
	layers: SvgLayer[];
	texts: TextRun[];
	background: string;
};

const svgImage = Effect.fnUntraced(function* (svg: string, fontCss: string) {
	const withFonts = svg.replace(/^<svg[^>]*>/, (open) => {
		return `${open}<style>${fontCss}</style>`;
	});
	const image = new Image();
	image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(withFonts)}`;
	yield* exportOperation("Cannot decode SVG image", () => image.decode());
	return image;
});

/** Decodes the layers, once the texts' fonts are loaded for the canvas too. */
const loadImages = Effect.fnUntraced(function* (
	{ layers, texts }: Rendered,
	fontCss: string,
) {
	const fonts = [...new Set(texts.map((t) => t.font))];
	const [images] = yield* Effect.all(
		[
			Effect.all(
				layers.map((layer) => svgImage(layer.svg, fontCss)),
				{ concurrency: "unbounded" },
			),
			Effect.all(
				fonts.map((font) =>
					exportOperation("Cannot load chart font", () =>
						document.fonts.load(font),
					),
				),
				{ concurrency: "unbounded" },
			),
		],
		{ concurrency: "unbounded" },
	);
	return images;
});

/** A canvas of the given CSS size, filled with `background`. */
const createCanvas = Effect.fnUntraced(function* (
	width: number,
	height: number,
	background: string,
) {
	const canvas = document.createElement("canvas");
	canvas.width = width * PIXEL_RATIO;
	canvas.height = height * PIXEL_RATIO;
	const context = canvas.getContext("2d");
	if (!context)
		return yield* new ChartExportError({ message: "Canvas 2D is unavailable" });
	context.scale(PIXEL_RATIO, PIXEL_RATIO);
	context.fillStyle = background;
	context.fillRect(0, 0, width, height);
	return { canvas, context };
});

function drawRendered(
	context: CanvasRenderingContext2D,
	{ layers, texts }: Rendered,
	images: readonly HTMLImageElement[],
) {
	context.translate(PADDING_PX, PADDING_PX);
	for (const [i, layer] of layers.entries()) {
		context.drawImage(images[i], layer.x, layer.y, layer.width, layer.height);
	}
	context.textBaseline = "middle";
	for (const run of texts) {
		context.fillStyle = run.color;
		context.font = run.font;
		context.fillText(run.text, run.x, run.y + run.height / 2);
	}
}

function encodePng(canvas: HTMLCanvasElement) {
	return exportOperation(
		"PNG encoding failed",
		() =>
			new Promise<Blob>((resolve, reject) =>
				canvas.toBlob(
					(blob) =>
						blob ? resolve(blob) : reject(new Error("PNG encoding failed")),
					"image/png",
				),
			),
	);
}

/** The rendered pieces as one PNG, padded around `contentWidth`. */
export const rasterize = Effect.fnUntraced(function* (
	rendered: Rendered,
	contentWidth: number,
	fontCss: string,
) {
	const images = yield* loadImages(rendered, fontCss);
	const width = contentWidth + PADDING_PX * 2;
	const height = Math.ceil(PADDING_PX * 2 + rendered.height);
	const { canvas, context } = yield* createCanvas(
		width,
		height,
		rendered.background,
	);
	drawRendered(context, rendered, images);
	return yield* encodePng(canvas);
});
