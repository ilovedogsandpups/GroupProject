using AdminPortal.Models;
using AdminPortal.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Configuration.AddJsonFile("appsettings.Local.json", optional: true, reloadOnChange: true);

builder.Services.Configure<LoyaltyApiOptions>(builder.Configuration.GetSection("LoyaltyApi"));
builder.Services.AddControllersWithViews();

var baseUrl = builder.Configuration["LoyaltyApi:BaseUrl"] ?? "https://xcodeappapi.xcode.com.my";

builder.Services.AddHttpClient<JwtTokenService>(client =>
{
    client.BaseAddress = new Uri(baseUrl);
    client.Timeout = TimeSpan.FromSeconds(20);
});

builder.Services.AddTransient<JwtAuthHandler>();

builder.Services.AddHttpClient<LoyaltyApiClient>(client =>
{
    client.BaseAddress = new Uri(baseUrl);
    client.Timeout = TimeSpan.FromSeconds(20);
}).AddHttpMessageHandler<JwtAuthHandler>();

var app = builder.Build();

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/Members/Index");
    app.UseHsts();
}

app.UseHttpsRedirection();
app.UseStaticFiles();
app.UseRouting();
app.UseAuthorization();

app.MapControllerRoute(
    name: "default",
    pattern: "{controller=Members}/{action=Index}/{id?}");

app.Run();