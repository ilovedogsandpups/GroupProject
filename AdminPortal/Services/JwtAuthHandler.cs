using System.Net;
using System.Net.Http.Headers;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;

namespace AdminPortal.Services;

public class JwtAuthHandler : DelegatingHandler
{
    private readonly IHttpContextAccessor _httpContextAccessor;

    public JwtAuthHandler(IHttpContextAccessor httpContextAccessor)
    {
        _httpContextAccessor = httpContextAccessor;
    }

    protected override async Task<HttpResponseMessage> SendAsync(
        HttpRequestMessage request,
        CancellationToken cancellationToken)
    {
        var httpContext = _httpContextAccessor.HttpContext;
        var token = httpContext?.User?.FindFirst("JwtToken")?.Value;

        if (string.IsNullOrWhiteSpace(token))
        {
            Console.WriteLine($"[JWT DEBUG] {request.RequestUri} -> NO TOKEN IN COOKIE (Authenticated: {httpContext?.User?.Identity?.IsAuthenticated})");
        }
        else
        {
            var cleanToken = token.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)
                ? token["Bearer ".Length..].Trim()
                : token.Trim();

            var preview = cleanToken.Length > 25 ? cleanToken[..25] + "..." : cleanToken;
            Console.WriteLine($"[JWT DEBUG] {request.RequestUri} -> Sending token (len={cleanToken.Length}): {preview}");
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", cleanToken);
        }

        var response = await base.SendAsync(request, cancellationToken);

        if (response.StatusCode == HttpStatusCode.Unauthorized && httpContext is not null)
        {
            await httpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
        }

        return response;
    }
}