namespace Beautora.DeviceAgent.Configuration;

/// <summary>
/// Single source of truth for where the local Device Agent / SDK posts cloud + DB updates.
/// Local hardware stays on the salon PC; attendance / device state is written to Beautora SaaS.
/// </summary>
public static class BeautoraCloudUrls
{
    /// <summary>Production Beautora web app (default for installed agents / Windows services).</summary>
    public const string Production = "https://www.beautora.app";

    /// <summary>Salon VPS / public IP deployment used alongside beautora.app.</summary>
    public const string ProductionIp = "http://158.220.110.8";

    /// <summary>Local Next.js during development only.</summary>
    public const string Development = "http://localhost:3000";

    /// <summary>Browser origins allowed to call the local Device Agent.</summary>
    public static readonly string[] BrowserOrigins =
    [
        Production,
        "https://beautora.app",
        ProductionIp,
        "https://158.220.110.8",
        Development,
        "https://localhost:3000"
    ];

    /// <summary>
    /// Resolve the cloud base URL (no trailing slash).
    /// Priority: BEAUTORA_APP_URL env → configured AppUrl → production.
    /// </summary>
    public static string Resolve(string? configuredAppUrl)
    {
        var fromEnv = Environment.GetEnvironmentVariable("BEAUTORA_APP_URL");
        var raw = !string.IsNullOrWhiteSpace(fromEnv)
            ? fromEnv
            : configuredAppUrl;

        if (string.IsNullOrWhiteSpace(raw))
            raw = Production;

        return Normalize(raw);
    }

    public static string Normalize(string url) =>
        (url ?? "").Trim().TrimEnd('/');

    public static bool IsLocalAppUrl(string? url)
    {
        if (string.IsNullOrWhiteSpace(url))
            return false;
        if (!Uri.TryCreate(Normalize(url), UriKind.Absolute, out var uri))
            return false;
        return uri.IsLoopback
               || string.Equals(uri.Host, "localhost", StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>
    /// Punch destinations. Local development stays on localhost only.
    /// Production posts to the configured URL plus beautora.app and the salon VPS IP.
    /// </summary>
    public static IReadOnlyList<string> PunchTargets(string? configuredAppUrl)
    {
        var primary = Resolve(configuredAppUrl);
        if (IsLocalAppUrl(primary))
            return [primary];

        var targets = new List<string>();
        void Add(string? url)
        {
            if (string.IsNullOrWhiteSpace(url))
                return;
            var normalized = Normalize(url);
            if (IsLocalAppUrl(normalized))
                return;
            if (!targets.Exists(x => string.Equals(x, normalized, StringComparison.OrdinalIgnoreCase)))
                targets.Add(normalized);
        }

        Add(primary);
        Add(Production);
        Add(ProductionIp);
        return targets;
    }

    /// <summary>Absolute URL for a path under the cloud app (e.g. /api/agent/thumb-punch).</summary>
    public static string Api(string? configuredAppUrl, string relativePath)
    {
        var baseUrl = Resolve(configuredAppUrl);
        var path = relativePath.StartsWith('/') ? relativePath : "/" + relativePath;
        return baseUrl + path;
    }

    public static IEnumerable<string> ApiAll(string? configuredAppUrl, string relativePath)
    {
        var path = relativePath.StartsWith('/') ? relativePath : "/" + relativePath;
        return PunchTargets(configuredAppUrl).Select(baseUrl => baseUrl + path);
    }
}
