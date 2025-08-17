"use strict";
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const UserSchema = new mongoose.Schema({
	username: String,
	password: String
});
const User = mongoose.model("User", UserSchema);

module.exports = {
	name: "auth",
	actions: {
		// reg usuario
		async register(ctx) {
			const { username, password } = ctx.params;
			const hash = await bcrypt.hash(password, 10);
			const user = new User({ username, password: hash });
			await user.save();
			return { success: true };
		},

		// login usuario
		async login(ctx) {
			const { username, password } = ctx.params;
			const user = await User.findOne({ username });
			if (!user) throw new Error("usuario no encontrado");
			const ok = await bcrypt.compare(password, user.password);
			if (!ok) throw new Error("clave invalida");
			const token = jwt.sign({ id: user._id, username }, process.env.JWT_SECRET, { expiresIn: "1h" });
			return { token };
		},

		// verif tken
		async verify(ctx) {
			try {
				const decoded = jwt.verify(ctx.params.token, process.env.JWT_SECRET);
				return decoded;
			} catch (e) {
				throw new Error("token invalido");
			}
		}
	},
	created() {
		mongoose.connect(process.env.MONGO_URI);
	}
};
