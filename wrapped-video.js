const WIDTH = 720;
const HEIGHT = 1280;
const FRAME_RATE = 24;
const TRANSITION_DURATION = 0.45;
const BITRATE = 1_800_000;

const colors = {
  paper: "#f6f1e7",
  ink: "#273d31",
  green: "#315c43",
  muted: "#7d8279",
  gold: "#bd9953",
  red: "#9d423b",
};

function wrapText(context, text, maxWidth) {
  const lines = [];
  const paragraphs = String(text || "").split(/\r?\n/);

  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }

    let line = "";
    for (const word of words) {
      if (context.measureText(word).width > maxWidth) {
        if (line) lines.push(line);
        line = "";
        for (const character of Array.from(word)) {
          if (context.measureText(line + character).width > maxWidth && line) {
            lines.push(line);
            line = character;
          } else {
            line += character;
          }
        }
      } else if (!line || context.measureText(`${line} ${word}`).width <= maxWidth) {
        line = line ? `${line} ${word}` : word;
      } else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }

  return lines.length ? lines : [""];
}

function createSlides(groups, teacherName, measureContext) {
  const slides = [{
    type: "cover",
    duration: 2.4,
    teacherName,
    senderCount: groups.length,
    wishCount: groups.reduce((count, group) => count + group.wishes.length, 0),
  }];

  for (const group of groups) {
    group.wishes.forEach((wish, wishIndex) => {
      measureContext.font = '500 29px "Playfair Display", Georgia, serif';
      const lines = wrapText(measureContext, wish.message, 520);
      const linesPerPage = wish.photo_url ? 8 : 15;
      const pageCount = Math.ceil(lines.length / linesPerPage);

      for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
        const pageLines = lines.slice(pageIndex * linesPerPage, (pageIndex + 1) * linesPerPage);
        slides.push({
          type: "wish",
          duration: Math.min(8, Math.max(2.6, 1.7 + pageLines.length * 0.32)),
          sender: group.sender,
          wishNumber: wishIndex + 1,
          wishCount: group.wishes.length,
          pageNumber: pageIndex + 1,
          pageCount,
          lines: pageLines,
          photoUrl: pageIndex === 0 ? wish.photo_url : "",
        });
      }
    });
  }

  slides.push({
    type: "closing",
    duration: 2.6,
    senderCount: groups.length,
    wishCount: groups.reduce((count, group) => count + group.wishes.length, 0),
    teacherName,
  });
  return slides;
}

function drawBackground(context) {
  const gradient = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
  gradient.addColorStop(0, "#fcf8ed");
  gradient.addColorStop(0.55, "#f3eddf");
  gradient.addColorStop(1, "#eee5d4");
  context.fillStyle = gradient;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  context.globalAlpha = 0.45;
  context.fillStyle = "#d9c99f";
  for (let index = 0; index < 28; index++) {
    const x = (index * 197 + 71) % WIDTH;
    const y = (index * 311 + 89) % HEIGHT;
    const radius = index % 3 === 0 ? 3 : 1.5;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;

  context.fillStyle = "#fffdf7";
  context.shadowColor = "rgba(63, 48, 26, .12)";
  context.shadowBlur = 30;
  context.shadowOffsetY = 12;
  context.beginPath();
  context.roundRect(30, 30, WIDTH - 60, HEIGHT - 60, 28);
  context.fill();
  context.shadowColor = "transparent";
  context.shadowBlur = 0;
  context.shadowOffsetY = 0;
}

function drawEyebrow(context, text, y) {
  context.fillStyle = colors.gold;
  context.font = '700 18px "DM Sans", Arial, sans-serif';
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.letterSpacing = "3px";
  context.fillText(text, WIDTH / 2, y);
  context.letterSpacing = "0px";
}

function drawCenteredText(context, text, y, font, color, maxWidth = 560) {
  context.fillStyle = color;
  context.font = font;
  context.textAlign = "center";
  context.textBaseline = "middle";
  const lines = wrapText(context, text, maxWidth);
  const lineHeight = parseFloat(font.match(/(\d+(?:\.\d+)?)px/)?.[1] || "36") * 1.3;
  const startY = y - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, index) => context.fillText(line, WIDTH / 2, startY + index * lineHeight, maxWidth));
  return lines.length;
}

function drawWishSlide(context, slide, images) {
  drawEyebrow(context, `MÓN QUÀ ${String(slide.wishNumber).padStart(2, "0")} / ${String(slide.wishCount).padStart(2, "0")}`, 145);
  drawCenteredText(
    context,
    `Từ ${slide.sender}`,
    235,
    '600 38px "Playfair Display", Georgia, serif',
    colors.green,
  );
  if (slide.pageCount > 1) {
    context.fillStyle = colors.muted;
    context.font = '500 17px "DM Sans", Arial, sans-serif';
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(`Lời chúc tiếp tục · ${slide.pageNumber}/${slide.pageCount}`, WIDTH / 2, 295);
  }

  context.fillStyle = "#fffaf0";
  context.strokeStyle = "#e8dfce";
  context.lineWidth = 2;
  context.beginPath();
  context.roundRect(66, 345, WIDTH - 132, 790, 20);
  context.fill();
  context.stroke();

  if (slide.photoUrl) {
    const image = images.get(slide.photoUrl);
    if (image) {
      const box = { x: 194, y: 382, width: 332, height: 265 };
      const scale = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      context.drawImage(image, box.x + (box.width - width) / 2, box.y + (box.height - height) / 2, width, height);
    }
  }

  context.fillStyle = colors.ink;
  context.font = '500 29px "Playfair Display", Georgia, serif';
  context.textAlign = "left";
  context.textBaseline = "top";
  const lineHeight = 42;
  const startY = slide.photoUrl ? 690 : 425;
  slide.lines.forEach((line, index) => context.fillText(line, 102, startY + index * lineHeight, 516));

  context.fillStyle = colors.gold;
  context.font = '24px Georgia, serif';
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("✦", WIDTH / 2, 1080);
}

function drawSlide(context, slide, images) {
  context.clearRect(0, 0, WIDTH, HEIGHT);
  drawBackground(context);
  context.textAlign = "center";

  if (slide.type === "cover") {
    drawEyebrow(context, "MỘT CUỐN LƯU BÚT", 350);
    context.fillStyle = colors.gold;
    context.font = '70px Georgia, serif';
    context.textBaseline = "middle";
    context.fillText("✦", WIDTH / 2, 460);
    drawCenteredText(
      context,
      `Những lời thương dành tặng ${slide.teacherName}`,
      600,
      '600 48px "Playfair Display", Georgia, serif',
      colors.green,
      560,
    );
    drawCenteredText(
      context,
      `${slide.senderCount} người · ${slide.wishCount} lời chúc`,
      770,
      '500 23px "DM Sans", Arial, sans-serif',
      colors.muted,
    );
    drawCenteredText(
      context,
      "Gom lại bằng tất cả yêu thương",
      875,
      'italic 26px "Playfair Display", Georgia, serif',
      colors.red,
    );
  } else if (slide.type === "wish") {
    drawWishSlide(context, slide, images);
  } else {
    drawEyebrow(context, "GÓP NHẶT TỪNG YÊU THƯƠNG", 435);
    context.fillStyle = colors.gold;
    context.font = '64px Georgia, serif';
    context.textBaseline = "middle";
    context.fillText("✦", WIDTH / 2, 545);
    drawCenteredText(
      context,
      `Chúc mừng sinh nhật ${slide.teacherName}`,
      675,
      '600 47px "Playfair Display", Georgia, serif',
      colors.green,
      560,
    );
    drawCenteredText(
      context,
      `${slide.senderCount} người đã gửi ${slide.wishCount} lời chúc`,
      825,
      '500 22px "DM Sans", Arial, sans-serif',
      colors.muted,
    );
    drawCenteredText(
      context,
      "Chúng em thương cô thật nhiều!",
      925,
      'italic 27px "Playfair Display", Georgia, serif',
      colors.red,
    );
  }

  context.fillStyle = colors.gold;
  context.font = '500 16px "DM Sans", Arial, sans-serif';
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("MÙA QUÀ YÊU THƯƠNG", WIDTH / 2, HEIGHT - 93);
}

async function loadSlideImages(slides) {
  const urls = [...new Set(slides.map((slide) => slide.photoUrl).filter(Boolean))];
  const entries = await Promise.all(urls.map((url) => new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve([url, image]);
    image.onerror = () => reject(new Error("Không tải được ảnh trong lời chúc. Hãy thử tải lại trang rồi xuất video lần nữa."));
    image.src = url;
  })));
  return new Map(entries);
}

function makeDownloadName(teacherName) {
  const safeName = teacherName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  return `wrapped-sinh-nhat-${safeName || "co-giao"}.mp4`;
}

function downloadVideo(buffer, teacherName, mimeType) {
  const blob = new Blob([buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = makeDownloadName(teacherName);
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function exportWrappedVideo(teacherName, groups, onProgress = () => {}) {
  if (!("VideoEncoder" in window)) {
    throw new Error("Trình duyệt này chưa hỗ trợ tạo video MP4. Hãy thử Chrome, Edge hoặc Safari phiên bản mới.");
  }

  onProgress("Đang chuẩn bị ảnh và nội dung...");
  await document.fonts.ready;

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Không thể khởi tạo khung hình video trên thiết bị này.");

  const slides = createSlides(groups, teacherName, context);
  const images = await loadSlideImages(slides);
  const { Output, Mp4OutputFormat, BufferTarget, CanvasSource, Quality, getFirstEncodableVideoCodec } =
    await import("https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/+esm");
  const format = new Mp4OutputFormat({ fastStart: "in-memory" });
  const codec = await getFirstEncodableVideoCodec(["avc"], {
    width: WIDTH,
    height: HEIGHT,
  });
  if (!codec) {
    throw new Error("Thiết bị này chưa hỗ trợ mã hóa video MP4 H.264.");
  }

  const target = new BufferTarget();
  const output = new Output({ format, target });
  const videoSource = new CanvasSource(canvas, {
    codec,
    quality: new Quality({ bitrate: BITRATE }),
  });
  output.addVideoTrack(videoSource, { frameRate: FRAME_RATE });
  await output.start();

  const slideCanvases = [document.createElement("canvas"), document.createElement("canvas")];
  slideCanvases.forEach((slideCanvas) => {
    slideCanvas.width = WIDTH;
    slideCanvas.height = HEIGHT;
  });
  const slideContexts = slideCanvases.map((slideCanvas) => slideCanvas.getContext("2d"));
  let activeCanvasIndex = 0;
  let activeSlideIndex = 0;
  drawSlide(slideContexts[activeCanvasIndex], slides[0], images);
  let slideStart = 0;
  const totalDuration = slides.reduce((total, slide) => total + slide.duration, 0);
  const totalFrames = Math.ceil(totalDuration * FRAME_RATE);

  try {
    for (let frame = 0; frame < totalFrames; frame++) {
      const timestamp = frame / FRAME_RATE;
      while (
        activeSlideIndex < slides.length - 1
        && timestamp >= slideStart + slides[activeSlideIndex].duration
      ) {
        slideStart += slides[activeSlideIndex].duration;
        activeSlideIndex++;
        const nextCanvasIndex = 1 - activeCanvasIndex;
        drawSlide(slideContexts[nextCanvasIndex], slides[activeSlideIndex], images);
        activeCanvasIndex = nextCanvasIndex;
      }

      const elapsed = timestamp - slideStart;
      const transitionProgress = activeSlideIndex > 0
        ? Math.min(elapsed / TRANSITION_DURATION, 1)
        : 1;
      context.clearRect(0, 0, WIDTH, HEIGHT);
      if (transitionProgress < 1) {
        const previousCanvas = slideCanvases[1 - activeCanvasIndex];
        context.drawImage(previousCanvas, -transitionProgress * WIDTH, 0);
        context.globalAlpha = transitionProgress;
        context.drawImage(slideCanvases[activeCanvasIndex], (1 - transitionProgress) * WIDTH, 0);
        context.globalAlpha = 1;
      } else {
        context.drawImage(slideCanvases[activeCanvasIndex], 0, 0);
      }

      await videoSource.add(timestamp, 1 / FRAME_RATE);
      if (frame % FRAME_RATE === 0 || frame === totalFrames - 1) {
        onProgress(`Đang tạo MP4... ${Math.round(((frame + 1) / totalFrames) * 100)}%`);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }

    videoSource.close();
    onProgress("Đang hoàn tất tệp MP4...");
    await output.finalize();
  } catch (error) {
    if (output.state === "started" || output.state === "finalizing") {
      await output.cancel();
    }
    throw error;
  } finally {
    slideCanvases.forEach((slideCanvas) => slideCanvas.remove());
  }

  if (!target.buffer) throw new Error("Không tạo được tệp MP4 hoàn chỉnh.");
  downloadVideo(target.buffer, teacherName, format.mimeType);
}
