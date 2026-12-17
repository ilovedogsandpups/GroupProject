using System.Net;
using System.Net.Http.Headers;

namespace AdminPortal.Services;

public class JwtAuthHandler : DelegatingHandler
{
    private readonly JwtTokenService _tokenService;

    public JwtAuthHandler(JwtTokenService tokenService)
    {
        _tokenService = tokenService;
    }

    protected override async Task<HttpResponseMessage> SendAsync(
        HttpRequestMessage request,
        CancellationToken cancellationToken)
    {
        var retryCopy = await CloneRequestAsync(request, cancellationToken);

        var token = await _tokenService.GetTokenAsync(forceRefresh: false, cancellationToken);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var response = await base.SendAsync(request, cancellationToken);

        if (response.StatusCode != HttpStatusCode.Unauthorized)
        {
            retryCopy.Dispose();
            return response;
        }

        response.Dispose();
        _tokenService.ClearToken();

        var freshToken = await _tokenService.GetTokenAsync(forceRefresh: true, cancellationToken);
        retryCopy.Headers.Authorization = new AuthenticationHeaderValue("Bearer", freshToken);

        var retryResponse = await base.SendAsync(retryCopy, cancellationToken);
        retryCopy.Dispose();
        return retryResponse;
    }

    private static async Task<HttpRequestMessage> CloneRequestAsync(
        HttpRequestMessage request,
        CancellationToken ct)
    {
        var clone = new HttpRequestMessage(request.Method, request.RequestUri)
        {
            Version = request.Version,
            VersionPolicy = request.VersionPolicy
        };

        if (request.Content is not null)
        {
            var bytes = await request.Content.ReadAsByteArrayAsync(ct);
            var contentClone = new ByteArrayContent(bytes);
            foreach (var header in request.Content.Headers)
            {
                contentClone.Headers.TryAddWithoutValidation(header.Key, header.Value);
            }
            clone.Content = contentClone;
        }

        foreach (var header in request.Headers)
        {
            clone.Headers.TryAddWithoutValidation(header.Key, header.Value);
        }

        foreach (var option in request.Options)
        {
            clone.Options.Set(new HttpRequestOptionsKey<object?>(option.Key), option.Value);
        }

        return clone;
    }
}