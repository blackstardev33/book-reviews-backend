"use strict";

const mongoose = require("mongoose");

// esquema de portada base64 separado para poder exponer por id
const CoverSchema = new mongoose.Schema({
	data: String,      // base64
	mime: String       // por ejemplo image/jpeg
});
const Cover = mongoose.model("Cover", CoverSchema);

// esquema de libro en la biblioteca
const BookSchema = new mongoose.Schema({
	userId: String,           // dueño del libro segun jwt
	titulo: String,
	autor: String,
	anio: String,
	portadaCoverId: String,   // id del documento en covers
	review: String,
	calificacion: Number,
	createdAt: { type: Date, default: Date.now }
});
const Book = mongoose.model("Book", BookSchema);

// historial de busquedas por usuario
const SearchSchema = new mongoose.Schema({
	userId: String,           // puede ser null si no hay login
	query: String,
	createdAt: { type: Date, default: Date.now }
});
const Search = mongoose.model("Search", SearchSchema);

// dwl imagen y conv a base64
async function urlToBase64(url) {
	const res = await fetch(url);
	if (!res.ok) return { base64: null, mime: null };
	const contentType = res.headers.get("content-type") || "image/jpeg";
	const buf = Buffer.from(await res.arrayBuffer());
	const base64 = `data:${contentType};base64,` + buf.toString("base64");
	return { base64, mime: contentType };
}

module.exports = {
	name: "books",

	actions: {
		// GET /api/books/search?q=nombre
		async search(ctx) {
			const q = (ctx.params.q || "").trim();
			if (!q) return [];

			// guardar historial de busqueda por usuario si esta autenticado
			const userId = ctx.meta.user ? ctx.meta.user.id : null;
			await new Search({ userId, query: q }).save();

			// pedir a openlibrary
			const res = await fetch(`https://openlibrary.org/search.json?title=${encodeURIComponent(q)}`);
			const data = await res.json();
			const items = (data.docs || []).slice(0, 10).map(d => ({
				openLibraryId: d.key, // por si se quiere guardar referencia
				titulo: d.title,
				autor: d.author_name ? d.author_name.join(", ") : "desconocido",
				anio: d.first_publish_year ? String(d.first_publish_year) : "",
				coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null
			}));

			// si alguno ya existe en biblioteca del usuario, reemplazar cover por nuestra portada local
			if (userId) {
				const titles = items.map(i => i.titulo);
				const existing = await Book.find({ userId, titulo: { $in: titles } });
				const mapByTitle = new Map(existing.map(b => [b.titulo, b]));
				return items.map(i => {
					const found = mapByTitle.get(i.titulo);
					if (found && found.portadaCoverId) {
						i.coverUrl = `/api/books/library/front-cover/${found.portadaCoverId}`;
					}
					return i;
				});
			}
			return items;
		},

		// GET /api/books/last-search
		async lastSearch(ctx) {
			const userId = ctx.meta.user ? ctx.meta.user.id : null;
			// si hay usuario, devolver las 5 ultimas del usuario
			// si no hay usuario, devolver las 5 ultimas globales
			const filter = userId ? { userId } : {};
			const last = await Search.find(filter).sort({ createdAt: -1 }).limit(5);
			return last.map(s => s.query);
		},

		// POST /api/books/my-library
		// guarda libro con portada en base64
		async add(ctx) {
			if (!ctx.meta.user) throw new Error("no autenticado");
			const { titulo, autor, anio, review, calificacion, portadaUrl, portadaBase64 } = ctx.params;

			// normalizar portada
			let coverId = null;
			if (portadaBase64 && portadaBase64.startsWith("data:")) {
				const mime = (portadaBase64.split(";")[0] || "image/jpeg").replace("data:", "");
				const c = await new Cover({ data: portadaBase64, mime }).save();
				coverId = c._id.toString();
			} else if (portadaUrl) {
				const { base64, mime } = await urlToBase64(portadaUrl);
				if (base64) {
					const c = await new Cover({ data: base64, mime }).save();
					coverId = c._id.toString();
				}
			}

			const doc = await new Book({
				userId: ctx.meta.user.id,
				titulo,
				autor,
				anio,
				portadaCoverId: coverId,
				review: review || "",
				calificacion: Number(calificacion) || 0
			}).save();

			return doc;
		},

		// GET /api/books/my-library/:id
		async get(ctx) {
			if (!ctx.meta.user) throw new Error("no autenticado");
			const doc = await Book.findOne({ _id: ctx.params.id, userId: ctx.meta.user.id });
			if (!doc) throw new Error("no encontrado");
			return doc;
		},

		// PUT /api/books/my-library/:id
		async update(ctx) {
			if (!ctx.meta.user) throw new Error("no autenticado");
			const { review, calificacion } = ctx.params;
			const doc = await Book.findOneAndUpdate(
				{ _id: ctx.params.id, userId: ctx.meta.user.id },
				{ review, calificacion: Number(calificacion) },
				{ new: true }
			);
			if (!doc) throw new Error("no encontrado");
			return doc;
		},

		// DELETE /api/books/my-library/:id
		async remove(ctx) {
			if (!ctx.meta.user) throw new Error("no autenticado");
			const doc = await Book.findOneAndDelete({ _id: ctx.params.id, userId: ctx.meta.user.id });
			if (!doc) throw new Error("no encontrado");
			// si tenia portada, borrarla para no dejar basura
			if (doc.portadaCoverId) await Cover.deleteOne({ _id: doc.portadaCoverId });
			return { ok: true };
		},

		// GET /api/books/my-library
		// filtros: q string en titulo o autor
		// excludeNoReview true para excluir libros sin review
		// sort rating_asc o rating_desc
		async list(ctx) {
			if (!ctx.meta.user) throw new Error("no autenticado");
			const { q, excludeNoReview, sort } = ctx.params;

			const filter = { userId: ctx.meta.user.id };
			if (q && q.trim()) {
				filter.$or = [
					{ titulo: { $regex: q, $options: "i" } },
					{ autor: { $regex: q, $options: "i" } }
				];
			}
			if (String(excludeNoReview) === "true") {
				filter.review = { $exists: true, $ne: "" };
			}

			const sortObj = {};
			if (sort === "rating_asc") sortObj.calificacion = 1;
			if (sort === "rating_desc") sortObj.calificacion = -1;

			const rows = await Book.find(filter).sort(sortObj);
			return rows;
		},

		// accion interna para obtener portada por id desde covers
		async coverById(ctx) {
			const c = await mongoose.model("Cover").findById(ctx.params.id);
			if (!c) throw new Error("no encontrado");
			return c;
		}
	},

	created() {
		// abrir conexion a mongo una sola vez
		mongoose.connect(process.env.MONGO_URI);
	}
};
