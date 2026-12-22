using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using Beautora.DeviceAgent.Configuration;
using Microsoft.Extensions.Options;

namespace Beautora.DeviceAgent.Security;

/// <summary>
/// Logs every inbound LAN request (especially from the ZK device) so we can see
/// if Cloud/ADMS traffic arrives — even on unexpected paths.
/// </summary>
public sealed class AdmsRequestProbeMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<AdmsRequestProbeMiddleware> _logger;

    public AdmsRequestProbeMiddleware(RequestDelegate next, ILogger<AdmsRequestProbeMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        var ip = context.Connection.RemoteIpAddress;
        var isLoopback = ip is not null && IPAddress.IsLoopback(ip);
        var path = context.Request.Path.Value ?? "";

        if (!isLoopback || path.StartsWith("/iclock", StringComparison.OrdinalIgnoreCase))
        {
            _logger.LogInformation(
                "INBOUND {Method} {Path}{Query} from {IP}",
                context.Request.Method,
                path,
                context.Request.QueryString.Value,
                ip);

            if (path.StartsWith("/iclock", StringComparison.OrdinalIgnoreCase) ||
                path.Contains("cdata", StringComparison.OrdinalIgnoreCase) ||
                path.Contains("iclock", StringComparison.OrdinalIgnoreCase))
            {
                SyncOps.DeviceAdapters.ZKTeco.Protocol.ZktecoWatcherDiagnostics.NoteAdmsRequest(
                    $"{context.Request.Method} {path}{context.Request.QueryString} from {ip}");
            }
        }

        await _next(context);
    }
}

public static class LanAddressHelper
{
    /// <summary>
    /// Prefer real private LAN IPs (192.168/10/172.16-31). Never return APIPA 169.254.x.x —
    /// those make ZK Cloud Server point at a dead address on Wi‑Fi-only laptops.
    /// </summary>
    public static string? GetPreferredLanIPv4()
    {
        try
        {
            var candidates = new List<(string Ip, int Rank)>();

            foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (ni.OperationalStatus != OperationalStatus.Up) continue;
                if (ni.NetworkInterfaceType is NetworkInterfaceType.Loopback) continue;

                foreach (var addr in ni.GetIPProperties().UnicastAddresses)
                {
                    if (addr.Address.AddressFamily != AddressFamily.InterNetwork) continue;
                    var s = addr.Address.ToString();
                    if (s.StartsWith("127.", StringComparison.Ordinal)) continue;
                    // Link-local / APIPA — useless for ZK ADMS
                    if (s.StartsWith("169.254.", StringComparison.Ordinal)) continue;

                    var rank = RankPrivateLan(s);
                    if (rank < 0) continue;
                    candidates.Add((s, rank));
                }
            }

            return candidates
                .OrderBy(c => c.Rank)
                .Select(c => c.Ip)
                .FirstOrDefault();
        }
        catch
        {
            /* ignore */
        }

        return null;
    }

    /// <summary>Lower rank = preferred. -1 = skip.</summary>
    private static int RankPrivateLan(string ip)
    {
        // Historic salon default subnet first, then any other 192.168.x
        if (ip.StartsWith("192.168.1.", StringComparison.Ordinal)) return 0;
        if (ip.StartsWith("192.168.", StringComparison.Ordinal)) return 1;
        if (ip.StartsWith("10.", StringComparison.Ordinal)) return 2;
        if (ip.StartsWith("172.", StringComparison.Ordinal) &&
            IPAddress.TryParse(ip, out var parsed))
        {
            var second = parsed.GetAddressBytes()[1];
            if (second is >= 16 and <= 31) return 3;
        }
        return -1;
    }
}
