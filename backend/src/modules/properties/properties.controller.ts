import type { Request } from "express";
import { z } from "zod";
import { parseListQuery } from "../../common/list-query.js";
import { tenantHandler, type UniqueConflict } from "../../common/tenant-handler.js";
import {
  archiveProperty,
  createProperty,
  deleteProperty,
  getProperty,
  listProperties,
  restoreProperty,
  updateProperty,
} from "./properties.service.js";
import { propertyCreateSchema, propertyListFilterSchema, propertyUpdateSchema } from "./properties.validation.js";

const propertyId = (request: Request) => z.string().uuid().parse(request.params.id);
const CODE_TAKEN: UniqueConflict = { code: "ERR_PROPERTY_CODE_TAKEN", detail: "Another property already uses this code." };

export const propertyListController = tenantHandler(
  (request, tx, actor) =>
    listProperties(
      tx,
      actor,
      parseListQuery(request.query, ["name", "code", "district", "createdAt", "updatedAt"], "name", "asc"),
      propertyListFilterSchema.parse(request.query),
    ),
  { raw: true },
);

export const propertyGetController = tenantHandler((request, tx, actor) => getProperty(tx, actor, propertyId(request)));

export const propertyCreateController = tenantHandler(
  (request, tx, actor) => createProperty(tx, actor, propertyCreateSchema.parse(request.body)),
  { status: 201, conflict: CODE_TAKEN },
);

export const propertyUpdateController = tenantHandler(
  (request, tx, actor) => updateProperty(tx, actor, propertyId(request), propertyUpdateSchema.parse(request.body)),
  { conflict: CODE_TAKEN },
);

export const propertyArchiveController = tenantHandler((request, tx, actor) => archiveProperty(tx, actor, propertyId(request)));

export const propertyRestoreController = tenantHandler((request, tx, actor) => restoreProperty(tx, actor, propertyId(request)));

export const propertyDeleteController = tenantHandler((request, tx, actor) => deleteProperty(tx, actor, propertyId(request)));
