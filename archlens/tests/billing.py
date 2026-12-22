"""An invoicing app used by the lens and drawing tests: a saga, a status enum, roles, messages and a screen."""
from .conftest import run_git, write

INVOICE = """namespace Billing.Domain;

public enum InvoiceStatus
{
    Draft,
    Submitted,
    Approved,
    Rejected,
    Paid
}

public class Invoice
{
    public Guid Id { get; set; }
    public string Number { get; set; } = "";
    public decimal Total { get; set; }
    public InvoiceStatus Status { get; private set; } = InvoiceStatus.Draft;

    public void Submit()
    {
        if (Status != InvoiceStatus.Draft) throw new InvalidOperationException("only a draft can be submitted");
        Status = InvoiceStatus.Submitted;
    }

    public void Approve()
    {
        if (Status != InvoiceStatus.Submitted) throw new InvalidOperationException("nothing to approve");
        Status = InvoiceStatus.Approved;
    }

    public void Reject()
    {
        if (Status != InvoiceStatus.Submitted) throw new InvalidOperationException("nothing to reject");
        Status = InvoiceStatus.Rejected;
    }

    public void Pay()
    {
        Status = InvoiceStatus.Paid;
    }
}
"""

MESSAGES = """namespace Billing.Contracts;

public record InvoiceSubmitted(Guid InvoiceId, decimal Total);
public record InvoiceApproved(Guid InvoiceId);
public record PaymentReceived(Guid InvoiceId, decimal Amount);
public record PaymentOverdue(Guid InvoiceId);
public record InvoiceClosed(Guid InvoiceId);
"""

DATA = """using Billing.Domain;
namespace Billing.Data;

public interface IInvoices
{
    Task<Invoice> Get(Guid id);
    Task Save(Invoice invoice);
}

public class BillingDb : DbContext
{
    public DbSet<Invoice> Invoices { get; set; }
}

public class InvoiceRepository(BillingDb db) : IInvoices
{
    public async Task<Invoice> Get(Guid id) => await db.Invoices.FindAsync(id);
    public async Task Save(Invoice invoice) => await db.SaveChangesAsync();
}
"""

SERVICE = """using Billing.Contracts;
using Billing.Data;
using Billing.Domain;
namespace Billing.Api;

public sealed class InvoiceService(IInvoices invoices, IPublishEndpoint bus)
{
    public async Task Submit(Guid id)
    {
        var invoice = await invoices.Get(id);
        invoice.Submit();
        await invoices.Save(invoice);
        await bus.Publish(new InvoiceSubmitted(invoice.Id, invoice.Total));
    }

    public async Task Approve(Guid id)
    {
        Invoice invoice = await invoices.Get(id);
        invoice.Approve();
        await invoices.Save(invoice);
        await bus.Publish(new InvoiceApproved(invoice.Id));
    }
}
"""

CONTROLLER = """using Billing.Contracts;
using Billing.Domain;
namespace Billing.Api;

public record InvoiceDto(Guid Id, string Number, string Status);

[ApiController]
[Authorize]
[Route("api/invoices")]
public class InvoicesController(InvoiceService service, IPublishEndpoint bus) : ControllerBase
{
    [HttpGet("{id}")]
    public Task<InvoiceDto> Read(Guid id) => Task.FromResult(new InvoiceDto(id, "", ""));

    [HttpPost("{id}/submit")]
    [Authorize(Roles = "Accountant")]
    public Task Submit(Guid id) => service.Submit(id);

    [HttpPost("{id}/approve")]
    [Authorize(Roles = "Manager,Owner")]
    public Task Approve(Guid id) => service.Approve(id);

    [HttpPost("paid")]
    [AllowAnonymous]
    public Task Paid(PaymentReceived payment) => bus.Publish(new PaymentReceived(payment.InvoiceId, payment.Amount));
}
"""

SAGA = """using Billing.Contracts;
namespace Billing.Payments;

public class InvoiceState : SagaStateMachineInstance
{
    public Guid CorrelationId { get; set; }
    public string CurrentState { get; set; } = "";
}

public class InvoiceSaga : MassTransitStateMachine<InvoiceState>
{
    public State AwaitingApproval { get; private set; }
    public State AwaitingPayment { get; private set; }
    public State Overdue { get; private set; }

    public Event<InvoiceSubmitted> Submitted { get; private set; }
    public Event<InvoiceApproved> Approved { get; private set; }
    public Event<PaymentReceived> Received { get; private set; }
    public Event<PaymentOverdue> Late { get; private set; }

    public InvoiceSaga()
    {
        InstanceState(x => x.CurrentState);

        Initially(
            When(Submitted)
                .TransitionTo(AwaitingApproval));

        During(AwaitingApproval,
            When(Approved)
                .TransitionTo(AwaitingPayment));

        During(AwaitingPayment, Overdue,
            When(Received)
                .Publish(context => new InvoiceClosed(context.Message.InvoiceId))
                .Finalize());

        During(AwaitingPayment,
            When(Late)
                .TransitionTo(Overdue));
    }
}
"""

MAIL = """using Billing.Contracts;
namespace Billing.Payments;

public class InvoiceMailer : IConsumer<InvoiceSubmitted>
{
    public Task Consume(ConsumeContext<InvoiceSubmitted> context) => Task.CompletedTask;
}
"""

WEB = """export type Invoice = { id: string; number: string; status: string };

export async function submitInvoice(id: string) {
  return fetch(`/api/invoices/${id}/submit`, { method: 'POST' });
}

export function InvoiceList({ invoices }: { invoices: Invoice[] }) {
  return <ul>{invoices.map(i => <li key={i.id} onClick={() => submitInvoice(i.id)}>{i.number}</li>)}</ul>;
}
"""


def project(refs=()):
    items = "".join(f'<ProjectReference Include="..\\{r}\\{r}.csproj" />' for r in refs)
    return f'<Project Sdk="Microsoft.NET.Sdk"><ItemGroup>{items}</ItemGroup></Project>\n'


def seed_billing(repo):
    write(repo, "Billing.Domain/Billing.Domain.csproj", project())
    write(repo, "Billing.Domain/Invoice.cs", INVOICE)
    write(repo, "Billing.Contracts/Billing.Contracts.csproj", project())
    write(repo, "Billing.Contracts/Messages.cs", MESSAGES)
    write(repo, "Billing.Data/Billing.Data.csproj", project(["Billing.Domain"]))
    write(repo, "Billing.Data/Invoices.cs", DATA)
    write(repo, "Billing.Api/Billing.Api.csproj", project(["Billing.Domain", "Billing.Data", "Billing.Contracts"]))
    write(repo, "Billing.Api/InvoiceService.cs", SERVICE)
    write(repo, "Billing.Api/InvoicesController.cs", CONTROLLER)
    write(repo, "Billing.Payments/Billing.Payments.csproj", project(["Billing.Contracts"]))
    write(repo, "Billing.Payments/InvoiceSaga.cs", SAGA)
    write(repo, "Billing.Payments/InvoiceMailer.cs", MAIL)
    write(repo, "web/package.json", '{ "name": "billing-web", "version": "1.0.0" }\n')
    write(repo, "web/src/invoices.tsx", WEB)
    run_git(repo, "add", "-A")
    run_git(repo, "commit", "-q", "-m", "Invoices: submit, approve, pay")


def cancel_change(repo):
    """What an agent did when asked to let people cancel an invoice: a new state, an endpoint, a message nobody hears."""
    write(repo, "Billing.Domain/Invoice.cs", INVOICE.replace("    Paid\n", "    Paid,\n    Cancelled\n").replace(
        "    public void Pay()", """    public void Cancel()
    {
        if (Status == InvoiceStatus.Paid) throw new InvalidOperationException("a paid invoice stays");
        Status = InvoiceStatus.Cancelled;
    }

    public void Pay()"""))
    write(repo, "Billing.Contracts/Messages.cs", MESSAGES + "public record InvoiceCancelled(Guid InvoiceId);\n")
    write(repo, "Billing.Api/InvoiceService.cs", SERVICE.rstrip()[:-1] + """
    public async Task Cancel(Guid id)
    {
        Invoice invoice = await invoices.Get(id);
        invoice.Cancel();
        await invoices.Save(invoice);
        await bus.Publish(new InvoiceCancelled(invoice.Id));
    }
}
""")
    write(repo, "Billing.Api/InvoicesController.cs", CONTROLLER.replace('    [HttpPost("paid")]', """    [HttpPost("{id}/cancel")]
    public Task Cancel(Guid id) => service.Cancel(id);

    [HttpPost("paid")]"""))
