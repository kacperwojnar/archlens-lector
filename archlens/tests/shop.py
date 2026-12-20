"""A small shop used by the grouping, query and rule tests."""
from .conftest import run_git, write

DATA = """namespace Shop.Data;

public interface IOrders
{
    Task Save(Order order);
}

public class Order
{
    public Guid Id { get; set; }
    public string Status { get; set; } = "Open";
}

public class SqlOrders : IOrders
{
    public Task Save(Order order) => Task.CompletedTask;
}

public static class Names
{
    public static string Clean(string value) => value.Trim();
}
"""

SERVICE = """using Shop.Data;
namespace Shop.Api;

public sealed class OrderService(IOrders orders, IPublishEndpoint bus)
{
    public async Task Place(Order order)
    {
        Validate(order);
        await orders.Save(order);
        await bus.Publish(new OrderPlaced(order.Id));
    }

    private static void Validate(Order order) { }
}

public record OrderPlaced(Guid Id);

public class OrderPlacedConsumer : IConsumer<OrderPlaced>
{
    public Task Consume(ConsumeContext<OrderPlaced> context) => Task.CompletedTask;
}

static class Endpoints
{
    public static void Map(WebApplication app)
    {
        var api = app.MapGroup("/api");
        api.MapPost("/orders", async (Order order, OrderService service) =>
        {
            RequireAdmin();
            await service.Place(order);
        });
    }

    static void RequireAdmin() { }
}
"""

CSPROJ_DATA = '<Project Sdk="Microsoft.NET.Sdk"></Project>\n'
CSPROJ_API = '''<Project Sdk="Microsoft.NET.Sdk">
  <ItemGroup>
    <ProjectReference Include="..\\Data\\Data.csproj" />
    <PackageReference Include="MassTransit" Version="8.0.0" />
  </ItemGroup>
</Project>
'''

WEB = """export async function place(order) {
  return api('/api/orders', { method: 'POST' });
}
"""


def seed(repo):
    write(repo, "Data/Data.csproj", CSPROJ_DATA)
    write(repo, "Data/Orders.cs", DATA)
    write(repo, "Api/Api.csproj", CSPROJ_API)
    write(repo, "Api/OrderService.cs", SERVICE)
    write(repo, "Api/Program.cs",
          "var builder = WebApplication.CreateBuilder();\n"
          "builder.Services.AddMassTransit(x => { x.AddConsumer<OrderPlacedConsumer>(); });\n")
    write(repo, "web/package.json", '{ "name": "shop-web", "version": "1.0.0" }\n')
    write(repo, "web/place.ts", WEB)
    write(repo, "README.md", "# shop\n")
    run_git(repo, "add", "-A")
    run_git(repo, "commit", "-q", "-m", "seed")


CANCEL = """using Shop.Data;
namespace Shop.Api;

public sealed class OrderService(IOrders orders, IPublishEndpoint bus)
{
    public async Task Place(Order order)
    {
        Validate(order);
        await orders.Save(order);
        await bus.Publish(new OrderPlaced(order.Id));
    }

    public async Task Cancel(Order order)
    {
        order.Status = "Cancelled";
        await orders.Save(order);
        await bus.Publish(new OrderCancelled(order.Id));
    }

    private static void Validate(Order order) { }
}

public record OrderPlaced(Guid Id);
public record OrderCancelled(Guid Id);

public class OrderPlacedConsumer : IConsumer<OrderPlaced>
{
    public Task Consume(ConsumeContext<OrderPlaced> context) => Task.CompletedTask;
}

public class OrderCancelledConsumer : IConsumer<OrderCancelled>
{
    public Task Consume(ConsumeContext<OrderCancelled> context) => Task.CompletedTask;
}

static class Endpoints
{
    public static void Map(WebApplication app)
    {
        var api = app.MapGroup("/api");
        api.MapPost("/orders", async (Order order, OrderService service) =>
        {
            RequireAdmin();
            await service.Place(order);
        });
        api.MapPost("/orders/cancel", async (Order order, OrderService service) =>
        {
            RequireAdmin();
            await service.Cancel(order);
        });
    }

    static void RequireAdmin() { }
}
"""


def mixed_change(repo):
    """Feature + unrelated rename + test + compose + package bump."""
    write(repo, "Api/OrderService.cs", CANCEL)
    write(repo, "Api/Program.cs",
          "var builder = WebApplication.CreateBuilder();\n"
          "builder.Services.AddMassTransit(x => {\n"
          "  x.AddConsumer<OrderPlacedConsumer>();\n"
          "  x.AddConsumer<OrderCancelledConsumer>();\n"
          "});\n")
    write(repo, "web/place.ts", WEB + """
export async function cancel(order) {
  return api('/api/orders/cancel', { method: 'POST' });
}
""")
    write(repo, "Data/Orders.cs", DATA.replace("Clean(", "Normalize(").replace("Clean", "Normalize"))
    write(repo, "Api.Tests/Api.Tests.csproj", '<Project Sdk="Microsoft.NET.Sdk"></Project>\n')
    write(repo, "Api.Tests/CancelTests.cs",
          "namespace Shop.Api.Tests;\npublic class CancelTests { public void Cancels() { } }\n")
    write(repo, "docker-compose.yml", "services:\n  api:\n    image: shop-api\n")
    write(repo, "Api/Api.csproj", CSPROJ_API.replace("8.0.0", "8.3.0"))
