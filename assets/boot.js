const parts = ["data/part-01.js", "data/part-02.js", "data/part-03.js", "data/part-04.js", "data/part-05.js", "data/part-06.js", "data/part-07.js"];
const scripts = ["assets/reader.js", "assets/supplement.js"];
(() => {
    const status = document.getElementById("pages-loading");
    const retry = document.getElementById("pages-retry");

    function loadScript(path) {
        return new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = path;
            script.onload = resolve;
            script.onerror = () => reject(new Error("Could not load " + path));
            document.head.append(script);
        });
    }

    function decodePart(part) {
        const binary = atob(part);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
        return bytes;
    }

    async function start() {
        window.mangaLexChunks = [];
        await Promise.all(parts.map(loadScript));
        const chunks = parts.map((_, index) => decodePart(window.mangaLexChunks[index]));
        delete window.mangaLexChunks;
        const stream = new Blob(chunks).stream().pipeThrough(new DecompressionStream("gzip"));
        window.mangaLexData = await new Response(stream).json();
        for (const script of scripts) await loadScript(script);
        document.getElementById("pages-status").remove();
    }

    retry.addEventListener("click", () => window.location.reload());
    start().catch(error => {
        console.error(error);
        status.textContent = "Не удалось загрузить базу MangaLex.";
        retry.hidden = false;
    });
})();
