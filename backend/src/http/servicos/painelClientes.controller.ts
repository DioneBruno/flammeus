import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, Res } from "@nestjs/common";
import type { Response } from "express";
import {
  AlterarPlanoClienteUsecase,
  ClientesPainelUsecase,
  DeletarPlanoClienteUsecase,
  IncluirPlanoClienteUsecase,
  ListarPlanosClienteUsecase,
} from "src/@modules/servicos/planosCliente/planosCliente.usecases";
import { exigirAdmin } from "../middleware/perfil.middleware";

function camposPlano(body: any) {
  return { nome: body?.nome, valorMensal: body?.valorMensal, maxDestinos: body?.maxDestinos, ativo: body?.ativo };
}

@Controller("servicos/painel")
export class PainelClientesController {
  constructor(
    readonly clientes: ClientesPainelUsecase,
    readonly listarPlanos: ListarPlanosClienteUsecase,
    readonly incluirPlano: IncluirPlanoClienteUsecase,
    readonly alterarPlano: AlterarPlanoClienteUsecase,
    readonly deletarPlano: DeletarPlanoClienteUsecase,
  ) {}

  @Get("clientes")
  async listar(@Req() req: any, @Query() query: any, @Res() res: Response) {
    const { data, meta } = await this.clientes.listar(req.companyUuid, query ?? {});
    return res.status(200).json({ success: true, data, meta });
  }

  @Patch("clientes/:uuid/plano")
  async planoDoCliente(@Req() req: any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.clientes.alterarPlano(req.companyUuid, uuid, body?.planoUuid);
    return res.status(200).json({ success: true });
  }

  @Get("planos-cliente")
  async planos(@Req() req: any, @Res() res: Response) {
    return res.status(200).json({ success: true, data: await this.listarPlanos.execute(req.companyUuid) });
  }

  @Post("planos-cliente")
  async novoPlano(@Req() req: any, @Body() body: any, @Res() res: Response) {
    return res.status(201).json({ success: true, data: await this.incluirPlano.execute({ companyUuid: req.companyUuid, ...camposPlano(body) }) });
  }

  @Patch("planos-cliente/:uuid")
  async editarPlano(@Req() req: any, @Param("uuid") uuid: string, @Body() body: any, @Res() res: Response) {
    await this.alterarPlano.execute({ companyUuid: req.companyUuid, uuid, ...camposPlano(body) });
    return res.status(200).json({ success: true });
  }

  @Delete("planos-cliente/:uuid")
  async excluirPlano(@Req() req: any, @Param("uuid") uuid: string, @Res() res: Response) {
    exigirAdmin(req);
    await this.deletarPlano.execute({ companyUuid: req.companyUuid, uuid });
    return res.status(200).json({ success: true });
  }
}
