namespace cems_api.Services
{
    /// <summary>
    /// The login token travels only in this cookie, never in JavaScript-visible storage or response bodies.
    /// HttpOnly: page scripts (and anything injected into the page) cannot read it.
    /// Secure: sent only over HTTPS outside Development.
    /// SameSite=Strict: the browser never attaches it to requests started by another website, which blocks
    /// cross-site request forgery.
    /// </summary>
    public static class SessionCookie
    {
        public const string Name = "cems_session";

        /// <summary>A session ends after this long without any request; each request renews it (see Program.cs).</summary>
        public static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(30);

        public static void Append(HttpContext context, string token) =>
            context.Response.Cookies.Append(Name, token, Options(context, Lifetime));

        public static void Delete(HttpContext context) =>
            context.Response.Cookies.Delete(Name, Options(context, null));

        private static CookieOptions Options(HttpContext context, TimeSpan? maxAge) => new()
        {
            HttpOnly = true,
            // Plain http is allowed only on a developer's own machine (the Vite dev server).
            Secure = !context.RequestServices.GetRequiredService<IWebHostEnvironment>().IsDevelopment(),
            SameSite = SameSiteMode.Strict,
            Path = "/",
            MaxAge = maxAge,
        };
    }
}
