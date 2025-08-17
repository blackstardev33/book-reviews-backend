"use strict";

const mongoose = require("mongoose");
const Cover = mongoose.models.Cover || mongoose.model("Cover", new mongoose.Schema({
	data: String,
	mime: String
}));



module.exports = {
	name: "covers",

	actions: {
		// GET /api/books/library/front-cover/:id
		async front(ctx) {
			const id = ctx.params.id;
			const c = await Cover.findById(id);
			if (!c) {
			// devolver 404 limpio
				ctx.meta.$statusCode = 404;
				return "no encontrado";
			}

			// setear content type y return binario
			// api gateway acepta body como buffer
			const base64 = c.data.split(",")[1] || "";
			const buf = Buffer.from(base64, "base64");
			ctx.meta.$responseType = c.mime || "image/jpeg";
			return buf;
		}
	}
};
