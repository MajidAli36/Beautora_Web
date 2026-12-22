using System.Net.Http.Json;
using Beautora.DeviceAgent.Configuration;

namespace Beautora.DeviceAgent.Services.Attendance;

/// <summary>
/// Posts machine thumb punches to every registered Beautora cloud URL
/// (beautora.app and the salon production IP), except during local development.
/// </summary>
public static class BeautoraCloudPunch
{
    public static async Task<bool> PostThumbPunchAsync(
        IHttpClientFactory factory,
        DeviceAgentOptions options,
        string userId,
        DateTimeOffset at,
        string externalKey,
        CancellationToken cancellationToken,
        ILogger? logger = null)
    {
        var anyOk = false;
        var payload = new
        {
            thumbId = userId,
            action = "toggle",
            at = at.ToUniversalTime().ToString("O"),
            externalKey
        };

        foreach (var punchUrl in BeautoraCloudUrls.ApiAll(options.Beautora.AppUrl, "/api/agent/thumb-punch"))
        {
            try
            {
                var client = factory.CreateClient("BeautoraAttendance");
                using var request = new HttpRequestMessage(HttpMethod.Post, punchUrl);
                request.Headers.TryAddWithoutValidation("X-Beautora-Agent-Key", options.ApiKey);
                request.Content = JsonContent.Create(payload);
                using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
                timeout.CancelAfter(TimeSpan.FromSeconds(8));
                using var response = await client.SendAsync(request, timeout.Token);
                if (response.IsSuccessStatusCode)
                {
                    anyOk = true;
                    logger?.LogInformation("Thumb punch → {Url} ok user={User}", punchUrl, userId);
                }
                else
                {
                    logger?.LogWarning(
                        "Thumb punch → {Url} failed {Status} user={User}",
                        punchUrl,
                        (int)response.StatusCode,
                        userId);
                }
            }
            catch (Exception ex)
            {
                logger?.LogWarning(ex, "Thumb punch → {Url} error user={User}", punchUrl, userId);
            }
        }

        return anyOk;
    }
}
