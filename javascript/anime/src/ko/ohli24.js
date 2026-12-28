const mangayomiSources = [
  {
    name: "Ohli24",
    id: 2026122901,
    lang: "ko",
    baseUrl: "https://a102.ohli24.net",
    iconUrl: "https://www.google.com/s2/favicons?sz=256&domain=ohli24.net",
    typeSource: "single",
    itemType: 1,
    version: "0.1.2",
    pkgPath: "anime/src/ko/ohli24.js",
    isManga: false,
    isNsfw: false,
    isFullData: false,
    appMinVerReq: "0.5.0",
    sourceCodeUrl: "https://raw.githubusercontent.com/ebdlald-arch/mangayomi-ohli24/main/javascript/anime/src/ko/ohli24.js",
    dateFormat: "",
    dateFormatLocale: "ko",
    additionalParams: "",
    sourceCodeLanguage: 1,
    notes: "Unofficial community source. Uses only URLs exposed by public pages."
  },
];

class DefaultExtension extends MProvider {
  constructor() {
    super();
    this.client = new Client({ useDartHttpClient: true });
  }

  get headers() {
    return {
      "Referer": this.source.baseUrl + "/",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36"
    };
  }

  getHeaders(url) {
    return { "Referer": this.source.baseUrl + "/", "Origin": this.source.baseUrl };
  }

  get supportsLatest() { return true; }

  async html(url) {
    const res = await this.client.get(url, this.headers);
    return res.body || "";
  }

  decode(s) {
    return String(s || "")
      .replace(/&amp;/g, "&").replace(/&quot;/g, '"')
      .replace(/&#0*39;|&apos;/g, "'").replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">").replace(/&nbsp;|&#160;|&#x0*a0;/gi, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
      .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
  }

  clean(s) {
    return this.decode(String(s || "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
  }

  absolute(url) {
    if (!url) return "";
    const u = this.decode(url.trim());
    if (/^https?:\/\//i.test(u)) return u;
    if (u.startsWith("//")) return "https:" + u;
    return this.source.baseUrl + (u.startsWith("/") ? "" : "/") + u;
  }

  parseAnimeCards(html) {
    const list = [];
    const seen = {};
    const rx = /<a\b([^>]*?)href=["']([^"']*\/\d+\/[^"']+\.html(?:\?[^"']*)?)["']([^>]*)>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = rx.exec(html)) !== null) {
      const href = this.absolute(m[2]);
      if (seen[href]) continue;
      const body = m[4];
      const attrs = m[1] + " " + m[3];
      const titleAttr = attrs.match(/(?:title|aria-label)=["']([^"']+)["']/i);
      const heading = body.match(/<(?:h[1-6]|span|div)[^>]*>([\s\S]*?)<\/(?:h[1-6]|span|div)>/i);
      const imgTag = body.match(/<img\b[^>]*>/i);
      const img = imgTag && (
        imgTag[0].match(/(?:data-lazy-src|data-src|data-original|data-echo|src)=["']([^"']+)["']/i) ||
        imgTag[0].match(/srcset=["']([^"']+)["']/i)
      );
      const bg = body.match(/background-image\s*:\s*url\(["']?([^"')]+)["']?\)/i);
      const title = this.clean(titleAttr ? titleAttr[1] : heading ? heading[1] : body);
      if (!title || title.length < 2 || title.length > 160) continue;
      // Episode pages are numeric paths too; ignore links whose visible label is episode-only.
      if (/\d+\s*화\s*$/.test(title) && !/thumbnail|poster|cover/i.test(attrs + body)) continue;
      seen[href] = true;
      list.push({
        name: title,
        title,
        url: href,
        link: href,
        imageUrl: img ? this.absolute(img[1].split(",")[0].trim().split(/\s+/)[0]) : (bg ? this.absolute(bg[1]) : "")
      });
    }
    return list;
  }

  hasNext(html) {
    return /rel=["']next["']|class=["'][^"']*(?:next|pagination-next)[^"']*["']/i.test(html);
  }

  async getPopular(page) {
    const p = Math.max(1, Number(page) || 1);
    const url = this.source.baseUrl + (p > 1 ? "/page/" + p : "/");
    const html = await this.html(url);
    return { list: this.parseAnimeCards(html), hasNextPage: this.hasNext(html) };
  }

  async getLatestUpdates(page) {
    const p = Math.max(1, Number(page) || 1);
    // /ing is the site's recently-updated / currently-airing list, ordered newest first.
    const url = this.source.baseUrl + "/ing" + (p > 1 ? "?page=" + p : "");
    const html = await this.html(url);
    return { list: this.parseAnimeCards(html), hasNextPage: this.hasNext(html) };
  }

  async search(query, page) {
    const p = Math.max(1, Number(page) || 1);
    const url = this.source.baseUrl + "/?s=" + encodeURIComponent(query || "") + (p > 1 ? "&paged=" + p : "");
    const html = await this.html(url);
    return { list: this.parseAnimeCards(html), hasNextPage: this.hasNext(html) };
  }

  async getDetail(url) {
    const pageUrl = this.absolute(url);
    const html = await this.html(pageUrl);
    const title = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) ||
      html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)/i);
    const poster = html.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']+)/i) ||
      html.match(/<img\b[^>]*(?:class=["'][^"']*(?:poster|cover|thumb)[^"']*["'])[^>]*(?:src|data-src)=["']([^"']+)/i);
    const desc = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)/i);
    const chapters = [];
    const seen = {};
    const rx = /<a\b[^>]*href=["']([^"']*\/\d+\/[^"']+\.html(?:\?[^"']*)?)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = rx.exec(html)) !== null) {
      const href = this.absolute(m[1]);
      if (href === pageUrl || seen[href]) continue;
      const label = this.clean(m[2]);
      if (!label || !/(?:화|회|\d+\s*화|\d+\s*회|에피소드)/i.test(label)) continue;
      seen[href] = true;
      chapters.push({ name: label, url: href, dateUpload: "" });
    }
    return {
      name: this.clean(title ? title[1] : "") || "Ohli24",
      imageUrl: poster ? this.absolute(poster[1]) : "",
      description: this.clean(desc ? desc[1] : ""),
      author: "",
      genre: [],
      status: 5,
      link: pageUrl,
      episodes: chapters,
      chapters
    };
  }

  async getVideoList(url) {
    const pageUrl = this.absolute(url);
    const pageHtml = await this.html(pageUrl);
    const out = [];
    const seen = {};

    const add = (src, quality, referer) => {
      if (!src) return;
      const value = this.absolute(this.decode(src).replace(/\\\\\\//g, "/"));
      if (!/^https?:\\/\\//i.test(value) || seen[value]) return;
      seen[value] = true;
      out.push({
        url: value,
        originalUrl: value,
        quality: quality || "Default",
        headers: { "Referer": referer || pageUrl },
        subtitles: []
      });
    };

    const extract = (html, referer) => {
      let m;
      const hlsRx = /["']((?:https?:)?\\/\\/[^"'\\s]+\\.m3u8(?:\\?[^"'\\s]*)?)["']/gi;
      while ((m = hlsRx.exec(html)) !== null) add(m[1], "HLS", referer);
      const sourceRx = /<(?:source|video)\\b[^>]*src=["']([^"']+)["'][^>]*>/gi;
      while ((m = sourceRx.exec(html)) !== null) add(m[1], "Direct", referer);
      const fileRx = /(?:file|src|hls|playlist)\\s*[:=]\\s*["']([^"']+\\.(?:m3u8|mp4)(?:\\?[^"']*)?)["']/gi;
      while ((m = fileRx.exec(html)) !== null) add(m[1], /m3u8/i.test(m[1]) ? "HLS" : "Direct", referer);
    };

    extract(pageHtml, pageUrl);

    // Resolve publicly embedded player pages and inspect their returned HTML.
    const iframeRx = /<(?:iframe|embed)\\b[^>]*src=["']([^"']+)["'][^>]*>/gi;
    let frame;
    const frameUrls = [];
    while ((frame = iframeRx.exec(pageHtml)) !== null) {
      const frameUrl = this.absolute(frame[1]);
      if (frameUrl && !frameUrls.includes(frameUrl)) frameUrls.push(frameUrl);
    }
    for (const frameUrl of frameUrls) {
      try {
        const frameHtml = await this.html(frameUrl);
        extract(frameHtml, frameUrl);
      } catch (_) {}
    }

    return out;
  }

  getFilterList() { return []; }
  getSourcePreferences() { return []; }
}
