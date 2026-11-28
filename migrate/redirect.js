// もとの URL（er-editor）を開いた人を、新しい URL（tunagu）の同じ場所へ送る
export default {
  fetch(request) {
    const u = new URL(request.url);
    u.hostname = u.hostname.replace(/^er-editor\./, "tunagu.");
    return Response.redirect(u.toString(), 301);
  },
};
