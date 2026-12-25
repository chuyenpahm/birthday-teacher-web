const STORAGE_KEY = "mua-qua-yeu-thuong-v1";
const sampleWishes = [
  { id: "sample-1", sender: "Minh Anh", message: "Chúc cô luôn thật nhiều sức khỏe, niềm vui và mãi giữ nụ cười rạng rỡ trên môi. Cảm ơn cô vì đã luôn dịu dàng dìu dắt chúng em!", photo: "" },
  { id: "sample-2", sender: "Tập thể lớp 12A", message: "Chúc cô có một ngày sinh nhật thật ấm áp và đáng nhớ. Chúng em thương cô nhiều lắm ạ!", photo: "" },
  { id: "sample-3", sender: "Hoàng Nam", message: "Cảm ơn cô vì những bài học hay và những lời động viên. Chúc cô tuổi mới bình an, hạnh phúc và luôn tràn đầy năng lượng!", photo: "" },
  { id: "sample-4", sender: "Thu Hà", message: "Mong mọi điều tốt đẹp nhất sẽ đến với cô. Chúc cô sinh nhật vui vẻ, luôn xinh đẹp và thành công ạ!", photo: "" },
  { id: "sample-5", sender: "Gia Bảo", message: "Chúc cô ngày nào cũng vui như ngày sinh nhật. Cảm ơn cô đã biến lớp học thành nơi đầy ắp yêu thương!", photo: "" },
];

const $ = (selector) => document.querySelector(selector);
const defaultIntroCopy = $("#intro-copy").innerHTML;
const config = window.BIRTHDAY_SUPABASE || {};
const onlineConfigured = Boolean(config.url && config.anonKey);
const client = onlineConfigured && window.supabase
  ? window.supabase.createClient(config.url, config.anonKey)
  : null;
const giftStage = $("#gift-stage");
const toast = $("#toast");
const giftMoveQueues = new Map();
let toastTimer;
let onlineMode = false;
let currentUser = null;
let currentEvent = null;
let isAdmin = false;
let teacherViewCode = null;
let teacherViewData = null;
let teacherTreeMode = false;
let teacherStorySlides = [];
let teacherStoryIndex = 0;
let teacherStoryTeacherName = "";
let teacherStoryGroups = [];
let teacherStoryAutoSlideCount = 0;
let teacherStorySlideDuration = 15000;
let teacherStoryTimer = null;
let teacherStoryProgressTimer = null;
let realtimeChannel = null;
let editingWishId = null;
let state = onlineConfigured
  ? { teacher: "Cô giáo thân yêu", wishes: [] }
  : readLocalState();

function readLocalState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return { teacher: "Cô giáo thân yêu", wishes: sampleWishes.map((wish) => ({ ...wish })) };
    const parsed = JSON.parse(saved);
    if (typeof parsed.teacher !== "string" || !Array.isArray(parsed.wishes)) throw new Error("Dữ liệu không hợp lệ");
    return parsed;
  } catch (error) {
    console.error("Không thể đọc dữ liệu lời chúc:", error);
    return { teacher: "Cô giáo thân yêu", wishes: sampleWishes.map((wish) => ({ ...wish })) };
  }
}

function saveLocalState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.error("Không thể lưu dữ liệu lời chúc:", error);
    showToast("Không lưu được. Ảnh có thể quá lớn, hãy thử ảnh khác.");
    return false;
  }
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3200);
}

function renderGifts() {
  const wishes = teacherTreeMode && teacherViewData ? teacherViewData.wishes : state.wishes;
  const personalOnly = onlineMode && Boolean(currentUser && currentEvent) && !teacherTreeMode;
  let ownGiftCount = 0;
  giftStage.replaceChildren();
  giftStage.setAttribute(
    "aria-label",
    teacherTreeMode ? "Cô giáo chọn một hộp quà để đọc lời chúc" : "Các hộp quà 3D quanh cây thông",
  );
  giftStage.dataset.personalOnly = String(personalOnly);
  wishes.forEach((wish, index) => {
    const isOwnGift = personalOnly && wish.author_id === currentUser.id;
    if (isOwnGift) ownGiftCount++;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "gift-accessibility-button";
    button.classList.toggle("is-own-gift", isOwnGift);
    button.dataset.wishIndex = String(index);
    button.dataset.canMove = String(
      !teacherTreeMode && (!onlineConfigured || Boolean(personalOnly && isOwnGift)),
    );
    button.textContent = `Mở món quà ${index + 1}`;
    button.setAttribute(
      "aria-label",
      isOwnGift
        ? `Hộp quà của bạn, món ${index + 1}. Chạm để mở, giữ và kéo để di chuyển.`
        : `Mở món quà ${index + 1}`,
    );
    button.addEventListener("click", () => {
      const suppressClick = Number(button.dataset.suppressClickUntil) > Date.now();
      delete button.dataset.suppressClickUntil;
      if (suppressClick) return;
      openWish(wish, teacherTreeMode && teacherViewData ? teacherViewData.teacher_name : state.teacher);
    });
    giftStage.append(button);
  });
  giftStage.dataset.ownGiftCount = String(ownGiftCount);
  window.dispatchEvent(new CustomEvent("birthday-wishes-changed", { detail: wishes }));
}

function renderAdmin() {
  $("#teacher-name").value = state.teacher;
  $("#wish-count").textContent = `${state.wishes.length} món quà`;
  $("#invite-code-display").hidden = !onlineMode || !isAdmin;
  $("#active-invite-code").textContent = currentEvent?.invite_code || "";
  $("#teacher-view-code-display").hidden = !onlineMode || !isAdmin || !teacherViewCode;
  $("#teacher-view-code-text").textContent = teacherViewCode || "";
  $("#admin-wish-form").hidden = !onlineMode || !isAdmin;
  const adminWishSender = $("#admin-wish-sender");
  if (!adminWishSender.value && typeof currentUser?.user_metadata?.display_name === "string") {
    adminWishSender.value = currentUser.user_metadata.display_name;
  }
  $("#reset-demo").hidden = onlineMode;
  $("#teacher-form").querySelector("label").textContent = "Tên hiển thị của giáo viên";
  $("#admin-dialog .admin-notice").textContent = onlineMode
    ? "Admin có thể đổi tên giáo viên, gửi lời chúc và quản lý các món quà."
    : "Bản xem trước lưu dữ liệu trên trình duyệt này. Chưa có tài khoản hoặc đồng bộ Internet.";
  const list = $("#admin-wishes");
  list.replaceChildren();
  if (!state.wishes.length) {
    const empty = document.createElement("p");
    empty.className = "empty-list";
    empty.textContent = "Chưa có lời chúc nào. Hãy mời mọi người gửi quà nhé!";
    list.append(empty);
    return;
  }
  state.wishes.forEach((wish, index) => {
    const row = document.createElement("div");
    row.className = "admin-row";
    const thumb = wish.photo ? document.createElement("img") : document.createElement("span");
    thumb.className = wish.photo ? "admin-thumb" : "admin-thumb admin-thumb-empty";
    if (wish.photo) {
      thumb.src = wish.photo;
      thumb.alt = "";
    } else {
      thumb.textContent = "✦";
    }
    const copy = document.createElement("div");
    copy.className = "admin-row-copy";
    const sender = document.createElement("strong");
    sender.textContent = wish.sender;
    const message = document.createElement("span");
    message.textContent = wish.message;
    copy.append(sender, message);
    const actions = document.createElement("div");
    actions.className = "row-actions";
    actions.append(
      makeAction("↑", "Chuyển lên", index === 0, () => moveWish(index, -1)),
      makeAction("↓", "Chuyển xuống", index === state.wishes.length - 1, () => moveWish(index, 1)),
      makeAction("×", "Xóa lời chúc", false, () => deleteWish(wish.id), "delete-button"),
    );
    row.append(thumb, copy, actions);
    list.append(row);
  });
}

function makeAction(label, accessibleName, disabled, action, extraClass = "") {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.setAttribute("aria-label", accessibleName);
  button.disabled = disabled;
  if (extraClass) button.classList.add(extraClass);
  button.addEventListener("click", action);
  return button;
}

function openWish(wish, teacherName = state.teacher) {
  $("#message-title").textContent = `Gửi đến ${teacherName}`;
  $("#message-body").textContent = wish.message;
  $("#message-sender").textContent = wish.sender;
  const canEdit = canEditWish(wish);
  const ownerActions = $("#message-owner-actions");
  ownerActions.hidden = !canEdit;
  if (canEdit) {
    $("#message-edit").dataset.wishId = wish.id;
    $("#message-delete").dataset.wishId = wish.id;
  }
  const photoWrap = $("#message-photo-wrap");
  photoWrap.replaceChildren();
  const photo = wish.photo || wish.photo_url;
  if (photo) {
    const image = document.createElement("img");
    image.src = photo;
    image.alt = `Ảnh được gửi bởi ${wish.sender}`;
    photoWrap.append(image);
  }
  $("#message-dialog").showModal();
}

function canEditWish(wish) {
  return Boolean(
    wish
    && onlineMode
    && currentUser
    && currentEvent
    && !teacherTreeMode
    && wish.author_id === currentUser.id,
  );
}

function startWishEdit(id) {
  const wish = state.wishes.find((item) => item.id === id);
  if (!canEditWish(wish)) {
    showToast("Bạn chỉ có thể chỉnh sửa lời chúc của mình.");
    return;
  }
  editingWishId = wish.id;
  const form = $("#wish-form");
  form.querySelector('[name="sender"]').value = wish.sender;
  form.querySelector('[name="message"]').value = wish.message;
  form.querySelector('[name="photo"]').value = "";
  form.querySelector(".gift-position-fieldset").hidden = true;
  $("#wish-form h2").textContent = "Chỉnh sửa lời chúc";
  $("#wish-form .modal-subtitle").textContent = "Cập nhật tên, lời chúc hoặc ảnh của bạn.";
  $("#wish-photo-hint").hidden = !wish.photo_path;
  $("#wish-photo-hint").textContent = wish.photo_path
    ? "Chọn ảnh mới để thay thế ảnh hiện tại, hoặc để trống để giữ nguyên."
    : "Thêm ảnh mới nếu bạn muốn.";
  $("#wish-photo-remove-option").hidden = !wish.photo_path;
  $("#wish-photo-remove").checked = false;
  form.querySelector('button[type="submit"]').textContent = "Lưu thay đổi";
  $("#message-dialog").close();
  $("#wish-dialog").showModal();
}

function resetWishEditor() {
  editingWishId = null;
  const form = $("#wish-form");
  form.reset();
  form.querySelector(".gift-position-fieldset").hidden = false;
  $("#wish-form h2").textContent = "Gửi lời thương";
  $("#wish-form .modal-subtitle").textContent = "Một lời chúc chân thành sẽ làm ngày hôm nay thêm ấm áp.";
  $("#form-error").textContent = "";
  $("#wish-photo-hint").hidden = true;
  $("#wish-photo-remove-option").hidden = true;
  form.querySelector('button[type="submit"]').innerHTML = 'Đặt quà dưới cây <span aria-hidden="true">✦</span>';
}

function showTeacherGiftTree() {
  if (!teacherViewData) {
    showToast("Phiên xem đã hết. Cô vui lòng nhập lại mã.");
    return;
  }
  teacherTreeMode = true;
  $("#teacher-view-mode-dialog").close();
  renderAll();
  $(".scene").scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    block: "center",
  });
}

function exitTeacherGiftTree() {
  teacherTreeMode = false;
  teacherViewData = null;
  renderAll();
}

function groupTeacherWishes(wishes) {
  const grouped = new Map();
  wishes.forEach((wish) => {
    const sender = wish.sender.trim() || "Ẩn danh";
    const key = sender.toLocaleLowerCase("vi-VN");
    if (!grouped.has(key)) grouped.set(key, { sender, wishes: [] });
    grouped.get(key).wishes.push(wish);
  });
  return [...grouped.values()];
}

function createTeacherWishCard(wish) {
  const card = document.createElement("article");
  card.className = "teacher-wish";
  const message = document.createElement("p");
  message.textContent = wish.message;
  card.append(message);
  if (wish.photo_url) {
    const image = document.createElement("img");
    image.src = wish.photo_url;
    image.alt = `Ảnh được gửi bởi ${wish.sender}`;
    image.loading = "lazy";
    card.append(image);
  }
  return card;
}

function createTeacherStoryCover(teacherName, senderCount) {
  const page = document.createElement("section");
  page.className = "teacher-story-page teacher-story-cover";
  const eyebrow = document.createElement("p");
  eyebrow.className = "eyebrow";
  eyebrow.textContent = "MỘT CUỐN LƯU BÚT";
  const star = document.createElement("span");
  star.className = "teacher-story-star";
  star.setAttribute("aria-hidden", "true");
  star.textContent = "✦";
  const title = document.createElement("h2");
  title.textContent = `Những lời thương dành tặng ${teacherName}`;
  const description = document.createElement("p");
  description.textContent = senderCount
    ? `${senderCount} người đã gửi những món quà nhỏ cho cô. Cùng mở từng trang nhé!`
    : "Cuốn lưu bút đang chờ những lời chúc đầu tiên.";
  page.append(eyebrow, star, title, description);
  return page;
}

function createTeacherPersonPage(group, index, total) {
  const page = document.createElement("section");
  page.className = "teacher-story-page teacher-story-person";
  const eyebrow = document.createElement("p");
  eyebrow.className = "eyebrow";
  eyebrow.textContent = `LỜI THƯƠNG ${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
  const title = document.createElement("h2");
  title.textContent = `Từ ${group.sender}, với tất cả yêu thương`;
  const wishes = document.createElement("div");
  wishes.className = "teacher-story-wishes";
  group.wishes.forEach((wish) => wishes.append(createTeacherWishCard(wish)));
  page.append(eyebrow, title, wishes);
  return page;
}

function createTeacherFoldersPage(groups) {
  const page = document.createElement("section");
  page.className = "teacher-story-page teacher-story-summary";
  const eyebrow = document.createElement("p");
  eyebrow.className = "eyebrow";
  eyebrow.textContent = "GÓP NHẶT TỪNG YÊU THƯƠNG";
  const title = document.createElement("h2");
  title.textContent = "Cuốn lưu bút của lớp";
  const description = document.createElement("p");
  description.className = "teacher-story-description";
  description.textContent = "Mỗi người một thư mục riêng — chạm vào để mở tất cả lời chúc.";
  const folders = document.createElement("div");
  folders.className = "teacher-story-folders";

  if (!groups.length) {
    const empty = document.createElement("p");
    empty.className = "empty-list";
    empty.textContent = "Chưa có lời chúc nào. Các em sẽ gửi quà sớm thôi!";
    folders.append(empty);
  }

  groups.forEach((group) => {
    const folder = document.createElement("details");
    folder.className = "teacher-folder";
    const heading = document.createElement("summary");
    const icon = document.createElement("span");
    icon.className = "teacher-folder-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = "📁";
    const sender = document.createElement("strong");
    sender.textContent = group.sender;
    const count = document.createElement("span");
    count.className = "teacher-folder-count";
    count.textContent = `${group.wishes.length} lời chúc`;
    heading.append(icon, sender, count);
    const contents = document.createElement("div");
    contents.className = "teacher-folder-contents";
    group.wishes.forEach((wish) => contents.append(createTeacherWishCard(wish)));
    folder.append(heading, contents);
    folders.append(folder);
  });

  page.append(eyebrow, title, description, folders);
  return page;
}

function clearTeacherStoryTimers() {
  clearTimeout(teacherStoryTimer);
  clearInterval(teacherStoryProgressTimer);
  teacherStoryTimer = null;
  teacherStoryProgressTimer = null;
}

function showTeacherStorySlide(index, direction = 1) {
  clearTeacherStoryTimers();
  teacherStoryIndex = index;
  const stage = $("#teacher-story-stage");
  const page = teacherStorySlides[index]();
  page.classList.add(direction < 0 ? "teacher-page-flip-back" : "teacher-page-flip-forward");
  stage.replaceChildren(page);

  const isSummary = index === teacherStorySlides.length - 1;
  $("#teacher-story-prev").disabled = index === 0;
  $("#teacher-story-next").textContent = isSummary ? "Đóng" : "Tiếp";
  $("#teacher-story-skip").hidden = isSummary;
  $("#teacher-story-page-label").textContent = `Trang ${index + 1} / ${teacherStorySlides.length}`;

  const progress = $("#teacher-story-progress-value");
  if (isSummary) {
    progress.style.width = "100%";
    return;
  }

  const startedAt = performance.now();
  const updateProgress = () => {
    const elapsed = Math.min(performance.now() - startedAt, teacherStorySlideDuration);
    const completed = (index + elapsed / teacherStorySlideDuration) / teacherStoryAutoSlideCount;
    progress.style.width = `${Math.min(completed * 100, 100)}%`;
  };
  updateProgress();
  teacherStoryProgressTimer = setInterval(updateProgress, 80);
  teacherStoryTimer = setTimeout(() => showTeacherStorySlide(index + 1), teacherStorySlideDuration);
}

function startTeacherStory(teacherName, wishes) {
  clearTeacherStoryTimers();
  const groups = groupTeacherWishes(wishes);
  teacherStoryTeacherName = teacherName;
  teacherStoryGroups = groups;
  teacherStorySlides = [
    () => createTeacherStoryCover(teacherName, groups.length),
    ...groups.map((group, index) => () => createTeacherPersonPage(group, index, groups.length)),
    () => createTeacherFoldersPage(groups),
  ];
  teacherStoryAutoSlideCount = teacherStorySlides.length - 1;
  teacherStorySlideDuration = groups.length
    ? Math.max(1200, Math.round(15000 / teacherStoryAutoSlideCount))
    : 2200;
  $("#teacher-story-export-status").hidden = true;
  $("#teacher-story-download").disabled = false;
  showTeacherStorySlide(0);
}

async function moveWish(index, offset) {
  const target = index + offset;
  if (target < 0 || target >= state.wishes.length) return;
  if (onlineMode) {
    const { error } = await client.rpc("move_event_wish", {
      wish_uuid: state.wishes[index].id,
      target_position: target,
    });
    if (error) {
      console.error("Không thể sắp xếp lời chúc:", error);
      showToast("Không thể đổi thứ tự. Vui lòng thử lại.");
      return;
    }
    await loadWishes();
    renderAll();
    return;
  }
  [state.wishes[index], state.wishes[target]] = [state.wishes[target], state.wishes[index]];
  if (saveLocalState()) {
    renderAll();
  } else {
    [state.wishes[index], state.wishes[target]] = [state.wishes[target], state.wishes[index]];
  }
}

async function deleteWish(id) {
  if (onlineMode) {
    const wish = state.wishes.find((item) => item.id === id);
    if (!isAdmin && !canEditWish(wish)) {
      showToast("Bạn chỉ có thể xóa lời chúc của mình.");
      return;
    }
    const { data: photoPath, error } = await client.rpc("delete_event_wish", { wish_uuid: id });
    if (error) {
      console.error("Không thể xóa lời chúc:", error);
      showToast("Không thể xóa lời chúc. Vui lòng thử lại.");
      return;
    }
    if (photoPath || wish?.photo_path) {
      const { error: photoError } = await client.storage.from("birthday-photos").remove([photoPath || wish.photo_path]);
      if (photoError) console.error("Không thể xóa ảnh của lời chúc:", photoError);
    }
    await loadWishes();
    renderAll();
    showToast("Đã xóa lời chúc.");
    return;
  }
  const previous = state.wishes;
  state.wishes = previous.filter((wish) => wish.id !== id);
  if (saveLocalState()) {
    renderAll();
    showToast("Đã xóa lời chúc.");
  } else {
    state.wishes = previous;
  }
}

function renderAll() {
  const activeTeacherName = teacherTreeMode && teacherViewData ? teacherViewData.teacher_name : state.teacher;
  $("#teacher-heading").textContent = activeTeacherName;
  $("#intro-copy").innerHTML = defaultIntroCopy;
  $("#teacher-view-open").hidden = teacherTreeMode || Boolean(currentUser);
  $("#teacher-tree-exit").hidden = !teacherTreeMode;
  $("#wish-cta").hidden = teacherTreeMode;
  giftStage.dataset.canArrange = String(
    !teacherTreeMode && (!onlineConfigured || Boolean(onlineMode && currentUser && currentEvent)),
  );
  if (teacherTreeMode) {
    $("#intro-copy").textContent = "Cô hãy xoay cây thông và chọn một hộp quà để đọc lời chúc.";
  }
  $("#demo-banner").hidden = onlineConfigured;
  $("#admin-open").hidden = onlineConfigured && (!onlineMode || !isAdmin);
  $("#logout-button").hidden = !onlineMode || !currentUser;
  $("#account-open").hidden = onlineMode && Boolean(currentUser);
  renderGifts();
  renderAdmin();
}

function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, 900 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Trình duyệt không thể xử lý ảnh này."));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", 0.72));
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Không thể đọc ảnh này. Hãy thử chọn ảnh khác."));
    };
    image.src = objectUrl;
  });
}

async function loadWishes() {
  const { data, error } = await client.from("wishes")
    .select("id,event_id,author_id,sender,message,photo_path,position,gift_position,gift_x,gift_z,gift_stack,created_at")
    .eq("event_id", currentEvent.id)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) throw error;
  state.wishes = await Promise.all(data.map(async (wish) => {
    let photo = "";
    if (wish.photo_path) {
      const { data: signed, error: signedError } = await client.storage
        .from("birthday-photos").createSignedUrl(wish.photo_path, 3600);
      if (signedError) console.error("Không thể tạo liên kết xem ảnh:", signedError);
      else photo = signed.signedUrl;
    }
    return { ...wish, sender: wish.sender, photo };
  }));
}

async function attachEvent(event, admin) {
  currentEvent = event;
  isAdmin = admin;
  onlineMode = true;
  state.teacher = event.teacher_name;
  teacherViewCode = null;
  if (admin) {
    const { data: codeRow, error: codeError } = await client.from("event_teacher_view_codes")
      .select("code")
      .eq("event_id", event.id)
      .single();
    if (codeError) throw codeError;
    teacherViewCode = codeRow.code;
  }
  await loadWishes();
  if (realtimeChannel) await client.removeChannel(realtimeChannel);
  realtimeChannel = client.channel(`event-${event.id}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "wishes", filter: `event_id=eq.${event.id}` }, async () => {
      try {
        await loadWishes();
        renderAll();
      } catch (error) {
        console.error("Không thể đồng bộ lời chúc mới:", error);
        showToast("Không thể tải lời chúc mới.");
      }
    })
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "events", filter: `id=eq.${event.id}` }, async (payload) => {
      state.teacher = payload.new.teacher_name;
      currentEvent = { ...currentEvent, ...payload.new };
      renderAll();
    })
    .subscribe();
  renderAll();
}

window.addEventListener("birthday-gift-moved", async (event) => {
  const { id, x, z, stack } = event.detail;
  const wish = state.wishes.find((item) => item.id === id);
  if (!wish || giftStage.dataset.canArrange !== "true") return;
  if (onlineMode && wish.author_id !== currentUser?.id) {
    console.error("Tài khoản chỉ được di chuyển hộp quà của mình.");
    showToast("Bạn chỉ có thể di chuyển hộp quà của mình.");
    renderGifts();
    return;
  }
  if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 8 || Math.abs(z) > 8
    || !Number.isInteger(stack) || stack < 0 || stack > 12) {
    console.error("Hộp quà được kéo đến vị trí không hợp lệ.");
    showToast("Vị trí hộp quà không hợp lệ.");
    return;
  }

  const previous = { gift_x: wish.gift_x, gift_z: wish.gift_z, gift_stack: wish.gift_stack };
  Object.assign(wish, { gift_x: x, gift_z: z, gift_stack: stack });
  if (!onlineMode) {
    if (!saveLocalState()) {
      Object.assign(wish, previous);
      renderGifts();
    }
    return;
  }

  const previousSave = giftMoveQueues.get(id) || Promise.resolve();
  const pendingSave = previousSave.catch(() => {}).then(async () => {
    const latestWish = state.wishes.find((item) => item.id === id);
    if (!latestWish) return;
    const { error } = await client.rpc("move_event_wish_gift", {
      wish_uuid: id,
      x_input: latestWish.gift_x,
      z_input: latestWish.gift_z,
      stack_input: latestWish.gift_stack,
    });
    if (error) throw error;
  });
  giftMoveQueues.set(id, pendingSave);

  try {
    await pendingSave;
  } catch (error) {
    console.error("Không thể lưu vị trí hộp quà:", error);
    showToast("Không lưu được vị trí hộp quà. Hãy thử lại.");
    if (giftMoveQueues.get(id) === pendingSave) {
      try {
        await loadWishes();
        renderAll();
      } catch (reloadError) {
        console.error("Không thể khôi phục vị trí hộp quà:", reloadError);
        showToast("Không thể tải lại vị trí hộp quà.");
      }
    }
  } finally {
    if (giftMoveQueues.get(id) === pendingSave) giftMoveQueues.delete(id);
  }
});

async function findUserEvent() {
  const { data: owned, error: ownedError } = await client.from("events")
    .select("id,admin_id,teacher_name,invite_code")
    .eq("admin_id", currentUser.id)
    .maybeSingle();
  if (ownedError) throw ownedError;
  if (owned) return attachEvent(owned, true);

  const { data: membership, error: membershipError } = await client.from("event_members")
    .select("event_id,events(id,admin_id,teacher_name,invite_code)")
    .eq("user_id", currentUser.id)
    .maybeSingle();
  if (membershipError) throw membershipError;
  if (membership?.events) return attachEvent(membership.events, false);

  const pending = sessionStorage.getItem("birthday-pending-onboarding");
  if (pending) {
    sessionStorage.removeItem("birthday-pending-onboarding");
    await completeOnboarding(JSON.parse(pending));
  } else {
    $("#event-dialog").showModal();
  }
}

async function acceptSession(session) {
  currentUser = session.user;
  onlineMode = true;
  $("#auth-dialog").close();
  renderAll();
  try {
    await findUserEvent();
  } catch (error) {
    console.error("Không thể tải sự kiện của tài khoản:", error);
    showToast("Không thể tải sự kiện. Hãy kiểm tra cấu hình Supabase và SQL schema.");
  }
}

async function completeOnboarding(details) {
  if (details.type === "admin") {
    const { data, error } = await client.rpc("create_event_for_current_user", {
      teacher_name_input: details.teacher.trim(),
    });
    if (error) throw error;
    const event = data?.[0];
    if (!event?.id) throw new Error("Không nhận được thông tin sự kiện vừa tạo.");
    $("#event-dialog").close();
    await attachEvent(event, true);
    showToast(`Đã tạo sự kiện. Mã mời: ${event.invite_code}`);
    return;
  }
  const { data: eventId, error } = await client.rpc("join_event_by_code", {
    invite_code_input: details.code.trim(),
  });
  if (error) throw error;
  const { data: event, error: eventError } = await client.from("events")
    .select("id,admin_id,teacher_name,invite_code").eq("id", eventId).single();
  if (eventError) throw eventError;
  $("#event-dialog").close();
  await attachEvent(event, false);
  showToast("Bạn đã tham gia sự kiện!");
}

function openAuth(mode = "login") {
  setAuthMode(mode);
  $("#auth-dialog").showModal();
}

function setAuthMode(mode) {
  const registering = mode === "signup";
  $("#signup-fields").hidden = !registering;
  $("#signup-extra").hidden = !registering;
  $("#auth-heading").textContent = registering ? "Tạo tài khoản" : "Đăng nhập";
  $("#auth-description").textContent = registering
    ? "Tạo tài khoản thành viên hoặc đăng ký tài khoản admin cho sự kiện mới."
    : "Đăng nhập để xem và gửi lời chúc trong sự kiện của lớp.";
  $("#auth-submit").textContent = registering ? "Tạo tài khoản" : "Đăng nhập";
  $("#auth-switch").hidden = registering;
  $("#account-name").required = registering;
  $("#invite-code").required = registering && $("#account-type").value === "member";
  $("#new-teacher").required = registering && $("#account-type").value === "admin";
  $("#auth-config-note").hidden = onlineConfigured;
}

function toggleAuthFields() {
  const adminSignup = $("#account-type").value === "admin";
  $("#invite-field").hidden = adminSignup;
  $("#new-event-field").hidden = !adminSignup;
  $("#invite-code").required = !adminSignup;
  $("#new-teacher").required = adminSignup;
}

function toggleEventFields() {
  const creating = $("#event-action").value === "create";
  $("#event-invite-field").hidden = creating;
  $("#event-teacher-field").hidden = !creating;
  $("#event-invite-code").required = !creating;
  $("#event-teacher-name").required = creating;
}

$("#wish-open").addEventListener("click", () => {
  if (onlineConfigured && !currentUser) return openAuth();
  if (onlineConfigured && !currentEvent) return $("#event-dialog").showModal();
  resetWishEditor();
  $("#wish-dialog").showModal();
});
$("#wish-dialog").addEventListener("close", resetWishEditor);
$("#message-edit").addEventListener("click", () => {
  startWishEdit($("#message-edit").dataset.wishId);
});
$("#message-delete").addEventListener("click", () => {
  const id = $("#message-delete").dataset.wishId;
  $("#message-dialog").close();
  void deleteWish(id);
});
$("#account-open").addEventListener("click", () => {
  if (!client) {
    $("#auth-config-note").hidden = false;
    openAuth();
    return;
  }
  openAuth();
});
$("#admin-open").addEventListener("click", () => {
  renderAdmin();
  $("#admin-dialog").showModal();
});
$("#teacher-view-open").addEventListener("click", () => {
  $("#teacher-view-error").textContent = "";
  $("#teacher-view-code-dialog").showModal();
});
$("#teacher-view-story").addEventListener("click", () => {
  if (!teacherViewData) {
    showToast("Phiên xem đã hết. Cô vui lòng nhập lại mã.");
    return;
  }
  const { teacher_name: teacherName, wishes } = teacherViewData;
  $("#teacher-view-mode-dialog").close();
  teacherViewData = null;
  startTeacherStory(teacherName, wishes);
  $("#teacher-view-results-dialog").showModal();
});
$("#teacher-view-tree").addEventListener("click", showTeacherGiftTree);
$("#teacher-tree-exit").addEventListener("click", exitTeacherGiftTree);
$("#teacher-view-mode-dialog").addEventListener("close", () => {
  if (!teacherTreeMode) teacherViewData = null;
});
$("#teacher-story-prev").addEventListener("click", () => {
  if (teacherStoryIndex > 0) showTeacherStorySlide(teacherStoryIndex - 1, -1);
});
$("#teacher-story-next").addEventListener("click", () => {
  if (teacherStoryIndex === teacherStorySlides.length - 1) {
    $("#teacher-view-results-dialog").close();
    return;
  }
  showTeacherStorySlide(teacherStoryIndex + 1);
});
$("#teacher-story-skip").addEventListener("click", () => {
  showTeacherStorySlide(teacherStorySlides.length - 1);
});
$("#teacher-story-download").addEventListener("click", async () => {
  const button = $("#teacher-story-download");
  const status = $("#teacher-story-export-status");
  button.disabled = true;
  status.hidden = false;
  status.textContent = "Đang chuẩn bị video...";
  try {
    const { exportWrappedVideo } = await import("./wrapped-video.js?v=tree-orbit-v25");
    await exportWrappedVideo(teacherStoryTeacherName, teacherStoryGroups, (message) => {
      status.textContent = message;
    });
    status.textContent = "Đã tạo xong MP4 và bắt đầu tải xuống.";
  } catch (error) {
    console.error("Không thể xuất video Wrapped MP4:", error);
    status.textContent = error.message || "Không thể tạo video. Vui lòng thử lại.";
  } finally {
    button.disabled = false;
  }
});
$("#teacher-view-results-dialog").addEventListener("close", clearTeacherStoryTimers);
$("#copy-teacher-view-code").addEventListener("click", async () => {
  if (!teacherViewCode) return;
  try {
    await navigator.clipboard.writeText(teacherViewCode);
    showToast("Đã sao chép mã xem của giáo viên.");
  } catch (error) {
    console.error("Không thể sao chép mã xem:", error);
    showToast("Không sao chép được mã. Hãy chọn và sao chép thủ công.");
  }
});
$("#teacher-view-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const errorBox = $("#teacher-view-error");
  const button = $("#teacher-view-submit");
  const code = $("#teacher-view-code").value.replace(/\s+/g, "").toUpperCase();
  errorBox.textContent = "";
  button.disabled = true;
  try {
    const response = await fetch(`${config.url}/functions/v1/teacher-view`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: config.anonKey,
      },
      body: JSON.stringify({ code }),
    });
    let result;
    try {
      result = await response.json();
    } catch (error) {
      console.error("Phản hồi xem lời chúc không phải JSON:", error);
      throw new Error("Dịch vụ xem lời chúc đang gặp sự cố. Hãy thử lại sau.");
    }
    if (!response.ok) throw new Error(result.error || "Không thể tải lời chúc.");
    if (typeof result.teacher_name !== "string" || !Array.isArray(result.wishes)) {
      throw new Error("Dữ liệu lời chúc không hợp lệ.");
    }
    teacherViewData = { teacher_name: result.teacher_name, wishes: result.wishes };
    teacherTreeMode = false;
    $("#teacher-view-code-dialog").close();
    $("#teacher-view-mode-dialog").showModal();
  } catch (error) {
    console.error("Không thể tải lời chúc cho giáo viên:", error);
    errorBox.textContent = error.message || "Không thể tải lời chúc. Hãy kiểm tra mã và thử lại.";
  } finally {
    button.disabled = false;
  }
});
$("#auth-mode-toggle").addEventListener("click", () => setAuthMode("signup"));
$("#account-type").addEventListener("change", toggleAuthFields);
$("#event-action").addEventListener("change", toggleEventFields);
document.querySelectorAll("[data-close]").forEach((button) => {
  button.addEventListener("click", () => document.getElementById(button.dataset.close).close());
});
document.querySelectorAll(".modal").forEach((dialog) => {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
});

$("#auth-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const errorBox = $("#auth-error");
  const button = $("#auth-submit");
  errorBox.textContent = "";
  if (!client) {
    errorBox.textContent = onlineConfigured
      ? "Thư viện Supabase chưa tải được. Kiểm tra kết nối Internet rồi tải lại trang."
      : "Cần cấu hình Supabase trước. Hãy điền URL và anon key trong config.js, rồi chạy supabase/schema.sql.";
    return;
  }
  button.disabled = true;
  try {
    const email = $("#account-email").value.trim();
    const password = $("#account-password").value;
    const registering = !$("#signup-extra").hidden;
    if (registering) {
      const type = $("#account-type").value;
      const details = type === "admin"
        ? { type, teacher: $("#new-teacher").value.trim() }
        : { type, code: $("#invite-code").value.trim() };
      if (type === "admin" && !details.teacher) throw new Error("Vui lòng nhập tên giáo viên.");
      if (type === "member" && !details.code) throw new Error("Vui lòng nhập mã mời.");
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: $("#account-name").value.trim() },
          emailRedirectTo: `${window.location.origin}${window.location.pathname}`,
        },
      });
      if (error) throw error;
      sessionStorage.setItem("birthday-pending-onboarding", JSON.stringify(details));
      if (!data.session) {
        errorBox.textContent = "Tài khoản đã tạo. Hãy xác nhận email, sau đó đăng nhập để hoàn tất tham gia sự kiện.";
        return;
      }
      await acceptSession(data.session);
    } else {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await acceptSession(data.session);
    }
  } catch (error) {
    console.error("Lỗi xác thực tài khoản:", error);
    errorBox.textContent = error.message || "Không thể hoàn tất thao tác tài khoản.";
  } finally {
    button.disabled = false;
  }
});

$("#event-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const errorBox = $("#event-error");
  errorBox.textContent = "";
  try {
    const creating = $("#event-action").value === "create";
    const details = creating
      ? { type: "admin", teacher: $("#event-teacher-name").value.trim() }
      : { type: "member", code: $("#event-invite-code").value.trim() };
    await completeOnboarding(details);
  } catch (error) {
    console.error("Không thể tham gia hoặc tạo sự kiện:", error);
    errorBox.textContent = error.message || "Không thể hoàn tất. Hãy kiểm tra mã mời và thử lại.";
  }
});

$("#logout-button").addEventListener("click", async () => {
  const { error } = await client.auth.signOut();
  if (error) {
    console.error("Không thể đăng xuất:", error);
    showToast("Không thể đăng xuất. Vui lòng thử lại.");
    return;
  }
  if (realtimeChannel) await client.removeChannel(realtimeChannel);
  realtimeChannel = null;
  currentUser = null;
  currentEvent = null;
  isAdmin = false;
  state = { teacher: "Cô giáo thân yêu", wishes: [] };
  renderAll();
  showToast("Đã đăng xuất.");
});

async function submitWishForm(form) {
  const isAdminWish = form.id === "admin-wish-form";
  const wasEditing = Boolean(editingWishId);
  const errorBox = form.querySelector(".form-error");
  const submitButton = form.querySelector('button[type="submit"]');
  errorBox.textContent = "";
  submitButton.disabled = true;
  let uploadedPath = "";
  let uploadedPathAttached = false;
  let photoCleanupWarning = false;
  try {
    const editingWish = editingWishId
      ? state.wishes.find((item) => item.id === editingWishId)
      : null;
    if (editingWishId && !canEditWish(editingWish)) {
      throw new Error("Bạn chỉ có thể chỉnh sửa lời chúc của mình.");
    }
    const file = form.querySelector('input[type="file"]').files[0];
    const removeCurrentPhoto = Boolean(
      editingWish && form.querySelector('[name="remove_photo"]').checked,
    );
    if (file && removeCurrentPhoto) {
      throw new Error("Hãy chọn ảnh mới hoặc xóa ảnh hiện tại, không thể chọn cả hai.");
    }
    if (file && !file.type.startsWith("image/")) throw new Error("Vui lòng chọn một tệp hình ảnh.");
    if (file && file.size > 8 * 1024 * 1024) throw new Error("Ảnh cần nhỏ hơn 8 MB.");
    const positionInput = form.querySelector('input[name="gift_position"]:checked');
    const giftPosition = Number(positionInput?.value);
    if (!Number.isInteger(giftPosition) || giftPosition < 0 || giftPosition > 7) {
      throw new Error("Hãy chọn vị trí đặt hộp quà quanh cây.");
    }
    const photo = file ? await resizeImage(file) : "";
    const wish = {
      sender: form.querySelector('[name="sender"]').value.trim(),
      message: form.querySelector('[name="message"]').value.trim(),
      photo,
      gift_position: giftPosition,
    };
    if (!wish.sender || !wish.message) throw new Error("Vui lòng nhập tên và lời chúc.");
    if (isAdminWish && (!onlineMode || !isAdmin)) {
      throw new Error("Chỉ Admin của sự kiện mới có thể gửi lời chúc tại đây.");
    }
    if (onlineConfigured && (!currentUser || !currentEvent)) {
      throw new Error("Hãy đăng nhập và tham gia một sự kiện trước khi gửi lời chúc.");
    }

    if (onlineMode) {
      if (photo) {
        const blob = await (await fetch(photo)).blob();
        uploadedPath = `${currentEvent.id}/${currentUser.id}/${crypto.randomUUID()}.jpg`;
        const { error: uploadError } = await client.storage.from("birthday-photos")
          .upload(uploadedPath, blob, { contentType: "image/jpeg", upsert: false });
        if (uploadError) throw uploadError;
      }
      if (editingWish) {
        const { error } = await client.from("wishes").update({
          sender: wish.sender,
          message: wish.message,
          photo_path: uploadedPath || (removeCurrentPhoto ? null : editingWish.photo_path),
        }).eq("id", editingWish.id).eq("author_id", currentUser.id).select("id").single();
        if (error) throw error;
        uploadedPathAttached = Boolean(uploadedPath);
        const oldPhotoPath = editingWish.photo_path;
        if (oldPhotoPath && (uploadedPath || removeCurrentPhoto)) {
          const { error: photoError } = await client.storage
            .from("birthday-photos").remove([oldPhotoPath]);
          if (photoError) {
            console.error("Không thể xóa ảnh cũ sau khi cập nhật lời chúc:", photoError);
            photoCleanupWarning = true;
          }
        }
      } else {
        const { error } = await client.from("wishes").insert({
          event_id: currentEvent.id,
          author_id: currentUser.id,
          sender: wish.sender,
          message: wish.message,
          photo_path: uploadedPath || null,
          position: state.wishes.length,
          gift_position: wish.gift_position,
        });
        if (error) throw error;
        uploadedPathAttached = Boolean(uploadedPath);
      }
      await loadWishes();
    } else {
      wish.id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
      state.wishes.push(wish);
      if (!saveLocalState()) {
        state.wishes.pop();
        throw new Error("Bộ nhớ trình duyệt đã đầy. Hãy thử gửi lời chúc không kèm ảnh.");
      }
    }
    form.reset();
    renderAll();
    if (!isAdminWish) $("#wish-dialog").close();
    showToast(wasEditing
      ? photoCleanupWarning ? "Đã sửa lời chúc, nhưng chưa xóa được ảnh cũ." : "Đã cập nhật lời chúc của bạn."
      : isAdminWish ? "Đã thêm lời chúc của Admin!" : "Món quà đã được đặt dưới cây thông!");
  } catch (error) {
    console.error("Không thể gửi lời chúc:", error);
    if (uploadedPath && !uploadedPathAttached && client) {
      const { error: cleanupError } = await client.storage.from("birthday-photos").remove([uploadedPath]);
      if (cleanupError) console.error("Không thể dọn ảnh tải lên chưa được gắn với lời chúc:", cleanupError);
    }
    errorBox.textContent = error.message || "Không thể gửi lời chúc. Vui lòng thử lại.";
  } finally {
    submitButton.disabled = false;
  }
}

$("#wish-form").addEventListener("submit", (event) => {
  event.preventDefault();
  void submitWishForm(event.currentTarget);
});
$("#admin-wish-form").addEventListener("submit", (event) => {
  event.preventDefault();
  void submitWishForm(event.currentTarget);
});

$("#teacher-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const teacher = $("#teacher-name").value.trim();
  if (!teacher) return;
  const previous = state.teacher;
  state.teacher = teacher;
  if (onlineMode) {
    const { error } = await client.from("events").update({ teacher_name: teacher }).eq("id", currentEvent.id);
    if (error) {
      state.teacher = previous;
      renderAll();
      console.error("Không thể cập nhật tên giáo viên:", error);
      showToast("Không thể lưu tên giáo viên. Vui lòng thử lại.");
      return;
    }
    currentEvent.teacher_name = teacher;
  } else if (!saveLocalState()) {
    state.teacher = previous;
    renderAll();
    return;
  }
  renderAll();
  showToast("Đã cập nhật tên giáo viên.");
});

$("#reset-demo").addEventListener("click", () => {
  const previous = state.wishes;
  state.wishes = sampleWishes.map((wish) => ({ ...wish }));
  if (saveLocalState()) {
    renderAll();
    showToast("Đã khôi phục các lời chúc mẫu.");
  } else {
    state.wishes = previous;
  }
});

async function initializeOnline() {
  if (!client) {
    renderAll();
    if (onlineConfigured) showToast("Không tải được thư viện Supabase. Kiểm tra kết nối Internet.");
    return;
  }
  try {
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (data.session) {
      onlineMode = true;
      currentUser = data.session.user;
      renderAll();
      await findUserEvent();
    }
  } catch (error) {
    console.error("Không thể khôi phục phiên đăng nhập:", error);
    showToast("Không thể kết nối Supabase. Kiểm tra cấu hình và thử tải lại.");
  }
  renderAll();
}

$("#account-type").value = "member";
window.addEventListener("birthday-tree3d-ready", () => {
  window.dispatchEvent(new CustomEvent("birthday-wishes-changed", { detail: state.wishes }));
});
$("#tree3d-module").addEventListener("error", () => {
  $(".scene").classList.add("tree3d-error");
  $("#tree3d-status").textContent = "Không tải được trình phát 3D. Bạn vẫn có thể mở quà từ danh sách.";
  $("#tree3d-rotate").disabled = true;
});
toggleAuthFields();
toggleEventFields();
renderAll();
initializeOnline();
