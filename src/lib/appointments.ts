import { and, asc, count, eq, gte, inArray, lt } from "drizzle-orm";
import { getTenantDb, type TenantDbRef } from "@/lib/tenant-db";
import { appointments, AppointmentStatus, clients, professionals, services, transactions } from "@/db/schema";

export type AppointmentRow = {
    id: string;
    startsAt: Date;
    endsAt: Date;
    status: AppointmentStatus;
    notes: string | null;
    salePending: boolean;
    client: { id: string; name: string; phone: string | null };
    professional: { id: string; name: string };
    service: {
        id: string;
        name: string;
        priceCents: number;
        durationMinutes: number;
    };
};

export type SaleAppointment = {
    id: string;
    status: AppointmentStatus;
    startsAt: Date;
    clientName: string;
    serviceName: string;
    servicePriceCents: number;
    professionalId: string;
    professionalName: string;
};

export async function getSaleAppointment(
    tenant: TenantDbRef,
    appointmentId: string,
): Promise<SaleAppointment | null> {
    const tenantDb = getTenantDb(tenant);
    const [row] = await tenantDb
        .select({
            id: appointments.id,
            status: appointments.status,
            startsAt: appointments.startsAt,
            clientName: clients.name,
            serviceName: services.name,
            servicePriceCents: services.priceCents,
            professionalId: professionals.id,
            professionalName: professionals.name,
        })
        .from(appointments)
        .innerJoin(clients, eq(appointments.clientId, clients.id))
        .innerJoin(professionals, eq(appointments.professionalId, professionals.id))
        .innerJoin(services, eq(appointments.serviceId, services.id))
        .where(
            and(
                eq(appointments.id, appointmentId),
                eq(appointments.tenantId, tenant.id),
            ),
        );
    if (!row) return null;
    return { ...row, status: row.status as AppointmentStatus };
}

export async function countAppointments(
    tenant: TenantDbRef,
    from: Date,
    to: Date,
): Promise<number> {
    const tenantDb = getTenantDb(tenant);
    const [row] = await tenantDb
        .select({ value: count() })
        .from(appointments)
        .where(
            and(
                eq(appointments.tenantId, tenant.id),
                gte(appointments.startsAt, from),
                lt(appointments.startsAt, to),
            ),
        );
    return row?.value ?? 0;
}

export async function listAppointmentStarts(
    tenant: TenantDbRef,
    from: Date,
    to: Date,
): Promise<Date[]> {
    const tenantDb = getTenantDb(tenant);
    const rows = await tenantDb
        .select({ startsAt: appointments.startsAt })
        .from(appointments)
        .where(
            and(
                eq(appointments.tenantId, tenant.id),
                gte(appointments.startsAt, from),
                lt(appointments.startsAt, to),
            ),
        );
    return rows.map((row) => row.startsAt);
}

export async function listAppointments(
    tenant: TenantDbRef,
    from: Date,
    to: Date,
    pagination?: { limit: number; offset: number },
): Promise<AppointmentRow[]> {
    const tenantDb = getTenantDb(tenant);
    const tenantId = tenant.id;

    const query = tenantDb
        .select({
            id: appointments.id,
            startsAt: appointments.startsAt,
            endsAt: appointments.endsAt,
            status: appointments.status,
            notes: appointments.notes,
            client: {
                id: clients.id,
                name: clients.name,
                phone: clients.phone,
            },
            professional: {
                id: professionals.id,
                name: professionals.name,
            },
            service: {
                id: services.id,
                name: services.name,
                priceCents: services.priceCents,
                durationMinutes: services.durationMinutes,
            },
        })
        .from(appointments)
        .innerJoin(clients, eq(appointments.clientId, clients.id))
        .innerJoin(professionals, eq(appointments.professionalId, professionals.id))
        .innerJoin(services, eq(appointments.serviceId, services.id))
        .where(
            and(
                eq(appointments.tenantId, tenantId),
                gte(appointments.startsAt, from),
                lt(appointments.startsAt, to),
            ),
        )
        .orderBy(asc(appointments.startsAt))
        .$dynamic();
    const rows = pagination
        ? await query.limit(pagination.limit).offset(pagination.offset)
        : await query;

    const completedIds = rows
        .filter((row) => row.status === "completed")
        .map((row) => row.id);
    const soldIds = new Set<string>();
    if (completedIds.length > 0) {
        const sold = await tenantDb
            .select({ appointmentId: transactions.appointmentId })
            .from(transactions)
            .where(
                and(
                    eq(transactions.tenantId, tenantId),
                    inArray(transactions.appointmentId, completedIds),
                ),
            );
        for (const row of sold) {
            if (row.appointmentId) soldIds.add(row.appointmentId);
        }
    }

    return rows.map((row) => ({
        ...row,
        status: row.status as AppointmentStatus,
        salePending: row.status === "completed" && !soldIds.has(row.id),
    }));
}
