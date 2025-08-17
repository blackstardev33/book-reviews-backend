"use strict";

const ApiGateway = require("moleculer-web");
const jwt = require("jsonwebtoken");
const cors = require("cors");

/**
 * @typedef {import('moleculer').ServiceSchema} ServiceSchema Moleculer's Service Schema
 * @typedef {import('moleculer').Context} Context Moleculer's Context
 * @typedef {import('http').IncomingMessage} IncomingRequest Incoming HTTP Request
 * @typedef {import('http').ServerResponse} ServerResponse HTTP Server Response
 * @typedef {import('moleculer-web').ApiSettingsSchema} ApiSettingsSchema API Setting Schema
 */

module.exports = {
	name: "api",
	mixins: [ApiGateway],

	/** @type {ApiSettingsSchema} More info about settings: https://moleculer.services/docs/0.14/moleculer-web.html */
	settings: {
		// Exposed port
		port: process.env.PORT || 3000,

		// Exposed IP
		ip: "0.0.0.0",

		// Global Express middlewares. More info: https://moleculer.services/docs/0.14/moleculer-web.html#Middlewares
		use: [],

		routes: [
			{
				path: "/api",

				whitelist: [
					"auth.register",
					"auth.login",
					"auth.me",
					"books.search",
					"books.lastSearch",
					"books.add",
					"books.get",
					"books.update",
					"books.remove",
					"books.list",
					"covers.front",
				],

				// Route-level Express middlewares. More info: https://moleculer.services/docs/0.14/moleculer-web.html#Middlewares
				use: [],

				// Enable/disable parameter merging method. More info: https://moleculer.services/docs/0.14/moleculer-web.html#Disable-merging
				mergeParams: true,

				// Enable authentication. Implement the logic into `authenticate` method. More info: https://moleculer.services/docs/0.14/moleculer-web.html#Authentication
				authentication: false,

				// Enable authorization. Implement the logic into `authorize` method. More info: https://moleculer.services/docs/0.14/moleculer-web.html#Authorization
				authorization: true,

				// The auto-alias feature allows you to declare your route alias directly in your services.
				// The gateway will dynamically build the full routes from service schema.
				autoAliases: true,

				aliases: {
					"POST auth/register": "auth.register",
					"POST auth/login": "auth.login",
					"GET  auth/me": "auth.me",

					"GET  books/search": "books.search",
					"GET  books/last-search": "books.lastSearch",
					"POST books/my-library": "books.add",
					"GET  books/my-library": "books.list",
					"GET  books/my-library/:id": "books.get",
					"PUT  books/my-library/:id": "books.update",
					"DELETE books/my-library/:id": "books.remove",

					"GET  books/library/front-cover/:id": "covers.front"
				},

				/**
				 * Before call hook. You can check the request.
				 * @param {Context} ctx
				 * @param {Object} route
				 * @param {IncomingRequest} req
				 * @param {ServerResponse} res
				 * @param {Object} data
				 *
				onBeforeCall(ctx, route, req, res) {
					// Set request headers to context meta
					ctx.meta.userAgent = req.headers["user-agent"];
				}, */

				/**
				 * After call hook. You can modify the data.
				 * @param {Context} ctx
				 * @param {Object} route
				 * @param {IncomingRequest} req
				 * @param {ServerResponse} res
				 * @param {Object} data
				onAfterCall(ctx, route, req, res, data) {
					// Async function which return with Promise
					return doSomething(ctx, res, data);
				}, */

				// Calling options. More info: https://moleculer.services/docs/0.14/moleculer-web.html#Calling-options
				callOptions: {},

				bodyParsers: {
					json: {
						strict: false,
						limit: "2MB"
					},
					urlencoded: {
						extended: true,
						limit: "2MB"
					}
				},

				// Mapping policy setting. More info: https://moleculer.services/docs/0.14/moleculer-web.html#Mapping-policy
				mappingPolicy: "restrict", //"all", // Available values: "all", "restrict"

				// Enable/disable logging
				logging: true
			}
		],

		// Do not log client side errors (does not log an error response when the error.code is 400<=X<500)
		log4XXResponses: false,
		// Logging the request parameters. Set to any log level to enable it. E.g. "info"
		logRequestParams: null,
		// Logging the response data. Set to any log level to enable it. E.g. "info"
		logResponseData: null,


		// Serve assets from "public" folder. More info: https://moleculer.services/docs/0.14/moleculer-web.html#Serve-static-files
		assets: {
			folder: "public",

			// Options to `server-static` module
			options: {}
		}
	},

	methods: {
		// autoriza rutas protegidas y deja publicas register, login, search, lastSearch y cover
		async authorize(ctx, route, req) {
			const publicActions = new Set([
				"auth.register",
				"auth.login",
				"books.search",
				"books.lastSearch",
				"covers.front"
			]);

			if (req.$action && publicActions.has(req.$action.name)) {
				return;
			}

			const auth = req.headers.authorization || "";
			const parts = auth.split(" ");
			if (parts.length === 2 && parts[0] === "Bearer") {
				try {
					const decoded = require("jsonwebtoken").verify(parts[1], process.env.JWT_SECRET);
					ctx.meta.user = { id: decoded.id, username: decoded.username };
					return;
				} catch (e) {
					const ApiGateway = require("moleculer-web");
					throw new ApiGateway.Errors.UnAuthorizedError(ApiGateway.Errors.ERR_NO_TOKEN, { message: "token invalido" });
				}
			}

			const ApiGateway = require("moleculer-web");
			throw new ApiGateway.Errors.UnAuthorizedError(ApiGateway.Errors.ERR_NO_TOKEN, { message: "token requerido" });
		}
	}

};
