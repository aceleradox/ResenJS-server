// addons/spotify.js — Spotify: músicas, álbuns, playlists, shows e podcasts
const SPOTIFY_TYPES = new Set(["track", "album", "playlist", "episode", "show", "artist"]);

function parseSpotify(input) {
  const raw = String(input || "").trim();

  // spotify:track:ID
  const uri = raw.match(/^spotify:(track|album|playlist|episode|show|artist):([A-Za-z0-9]+)/i);
  if (uri && SPOTIFY_TYPES.has(uri[1].toLowerCase())) {
    return { spotifyType: uri[1].toLowerCase(), spotifyId: uri[2], original: raw };
  }

  // open.spotify.com/track/ID?si=...
  const url = raw.match(
    /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]+)/i
  );
  if (url && SPOTIFY_TYPES.has(url[1].toLowerCase())) {
    return { spotifyType: url[1].toLowerCase(), spotifyId: url[2], original: raw };
  }

  return null;
}

function buildSpotifyMedia(input, options) {
  const parsed = parseSpotify(input);
  if (!parsed) return null;

  const { spotifyType, spotifyId } = parsed;
  const label =
    spotifyType === "episode"
      ? "Podcast"
      : spotifyType === "show"
        ? "Show / Podcast"
        : spotifyType === "playlist"
          ? "Playlist Spotify"
          : spotifyType === "album"
            ? "Álbum Spotify"
            : "Spotify";

  return {
    type: "spotify",
    url: `https://open.spotify.com/${spotifyType}/${spotifyId}`,
    spotifyType,
    spotifyId,
    spotifyUri: `spotify:${spotifyType}:${spotifyId}`,
    embedUrl: `https://open.spotify.com/embed/${spotifyType}/${spotifyId}?utm_source=generator&theme=0`,
    title: (options && options.title) || label,
    jam: true
  };
}

module.exports = {
  id: "spotify",
  name: "Spotify + Podcast + Jam",
  version: "1.1.0",
  icon: "🟢",
  description: "Música, álbum, playlist, show e podcast do Spotify. Play/pause e seek sincronizados como uma jam.",
  features: ["spotify", "podcast", "jam", "playlist", "album"],
  client: "spotify.js",

  setup(ctx) {
    ctx.app.get("/api/spotify/resolve", (req, res) => {
      const media = buildSpotifyMedia(req.query.url || "", {});
      if (!media) return res.status(400).json({ error: "Link do Spotify inválido" });
      res.json(media);
    });

    ctx.media.register({
      id: "spotify",
      resolve(input, options) {
        return buildSpotifyMedia(input, options);
      }
    });
  }
};
